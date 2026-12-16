import * as XLSX from "xlsx";
import fs from "fs";
import path from "path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Resend } from "resend";
import { formatFechaDDMMAAAA } from "./format";
import { detalleMantenimientoTexto, cambiosTexto } from "./mantenimiento-regulador";
import { cargarTodo } from "@/lib/alquiler/datos";
import { resumenSemana, htmlSemanaAlquiler } from "@/lib/alquiler/semana";

// V34 (pedido explícito: "Cambia los membretes de los reportes de app
// interno, ponlos como está el app, gris grafito"): los reportes de App
// Interno (PDF, correo y Excel) van en gris grafito #36454f, como el app.
// Se deja el nombre NAVY para no tocar todo el archivo.
const NAVY = { r: 54 / 255, g: 69 / 255, b: 79 / 255 };

// Qué secciones incluir en un reporte. Cualquier combinación es válida
// (por ejemplo, el reporte semanal por correo puede traer solo Salidas +
// Mantenimientos si así se configuró en Administración).
const SECCIONES = [
  { key: "salidas", label: "Salidas" },
  { key: "llenados", label: "Llenados" },
  { key: "inspecciones", label: "Inspecciones visuales" },
  { key: "mantenimientos", label: "Mantenimientos de reguladores" },
];

// Traduce el `tipo` (string, usado por la pantalla Reportes con un solo
// <select>) a un objeto `incluir` de secciones — la forma "real" que usan
// obtenerDatosReporte/construir*. Se mantiene por compatibilidad con el
// export route y con el valor histórico "ambos" (Salidas+Llenados, el
// único combo que existía antes de V5).
export function incluirDeTipo(tipo) {
  switch (tipo) {
    case "salidas":
      return { salidas: true };
    case "llenados":
    case "tanques":
      return { llenados: true };
    case "inspecciones":
      return { inspecciones: true };
    case "mantenimientos":
      return { mantenimientos: true };
    case "todos":
      return { salidas: true, llenados: true, inspecciones: true, mantenimientos: true };
    case "ambos":
    default:
      return { salidas: true, llenados: true };
  }
}

// Trae los datos de las secciones marcadas en `incluir`, dentro de un
// rango de fechas, con filtros opcionales (usuario, código de artículo,
// motivo, tipo de gas — estos tres solo aplican a salidas/llenados).
// `supabase` puede ser el cliente normal (con sesión) o el de servicio
// (sin sesión, para el cron).
export async function obtenerDatosReporte(
  supabase,
  { incluir, tipo, desde, hasta, usuarioId, codigo, motivo, tipoGas }
) {
  const secciones = incluir || incluirDeTipo(tipo);

  const desdeISO = new Date(desde).toISOString();
  // "hasta" incluye todo ese día
  const hastaDate = new Date(hasta);
  hastaDate.setHours(23, 59, 59, 999);
  const hastaISO = hastaDate.toISOString();

  let salidas = [];
  if (secciones.salidas) {
    let q = supabase
      .from("salidas_con_nombre")
      .select("*")
      .gte("created_at", desdeISO)
      .lte("created_at", hastaISO)
      .order("created_at", { ascending: true });
    if (usuarioId) q = q.eq("user_id", usuarioId);
    if (codigo) q = q.ilike("articulo", `%${codigo}%`);
    if (motivo && motivo !== "Todos") q = q.eq("motivo", motivo);
    const { data, error } = await q;
    if (error) {
      throw new Error(`Error consultando salidas: ${error.message || JSON.stringify(error)}`);
    }
    salidas = data || [];
  }

  let tanques = [];
  if (secciones.llenados) {
    let q = supabase
      .from("llenados_con_nombre")
      .select("*")
      .gte("created_at", desdeISO)
      .lte("created_at", hastaISO)
      .order("created_at", { ascending: true });
    if (usuarioId) q = q.eq("user_id", usuarioId);
    if (tipoGas && tipoGas !== "Todos") q = q.eq("tipo_gas", tipoGas);
    const { data, error } = await q;
    if (error) {
      throw new Error(`Error consultando llenados: ${error.message || JSON.stringify(error)}`);
    }
    tanques = data || [];
  }

  let inspecciones = [];
  if (secciones.inspecciones) {
    let q = supabase
      .from("inspecciones_con_nombre")
      .select("*")
      .gte("created_at", desdeISO)
      .lte("created_at", hastaISO)
      .order("created_at", { ascending: true });
    if (usuarioId) q = q.eq("user_id", usuarioId);
    // No falla el reporte completo si la tabla todavía no existe en un
    // proyecto que no ha corrido migration_06.sql — simplemente esa
    // sección sale vacía.
    const { data, error } = await q;
    if (error && error.code !== "42P01") {
      throw new Error(`Error consultando inspecciones: ${error.message || JSON.stringify(error)}`);
    }
    inspecciones = data || [];
  }

  let mantenimientos = [];
  if (secciones.mantenimientos) {
    let q = supabase
      .from("mantenimientos_con_nombre")
      .select("*")
      .gte("created_at", desdeISO)
      .lte("created_at", hastaISO)
      .order("created_at", { ascending: true });
    if (usuarioId) q = q.eq("user_id", usuarioId);
    const { data, error } = await q;
    if (error && error.code !== "42P01") {
      throw new Error(`Error consultando mantenimientos: ${error.message || JSON.stringify(error)}`);
    }
    mantenimientos = data || [];
  }

  return { salidas, tanques, inspecciones, mantenimientos };
}

// Personas que han registrado al menos un movimiento (de cualquier tipo),
// para el filtro "Usuario" de Reportes (no es la lista fija de
// "Autorizado por").
export async function obtenerUsuariosConMovimientos(supabase) {
  const resultados = await Promise.all(
    ["salidas", "llenados_tanques", "inspecciones_visuales", "mantenimientos_reguladores"].map(
      async (tabla) => {
        const { data, error } = await supabase
          .from(tabla)
          .select("user_id, nombre_usuario_snapshot");
        // Tolera que inspecciones_visuales/mantenimientos_reguladores no
        // existan todavía (migration_06.sql sin correr).
        if (error) return [];
        return data || [];
      }
    )
  );

  const mapa = new Map();
  for (const r of resultados.flat()) {
    if (!mapa.has(r.user_id)) {
      mapa.set(r.user_id, r.nombre_usuario_snapshot || "(sin nombre)");
    }
  }

  return Array.from(mapa.entries())
    .map(([id, nombre]) => ({ id, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

// Detalle de un mantenimiento de regulador para el reporte (pendiente de
// la lista "fuera de alcance", arreglado para V29, pedido explícito:
// "arreglalo para prox actualizacion") -- el reporte (PDF, Excel, vista
// previa y el "Reporte instantáneo"/semanal por correo) seguía mostrando
// solo la columna vieja `detalle` (texto libre), que dejó de llenarse
// cuando el formulario pasó a la lista de chequeo de migration_10.sql
// (limpieza_ultrasonido, presion_intermedia, o_rings) -- los
// mantenimientos nuevos salían con el detalle vacío. Ahora usa el mismo
// texto que la lista de Mantenimientos (app/equipos/mantenimiento-
// reguladores/page.js), más el `detalle` viejo si un registro de antes lo
// tiene. Ya no se corta a 60 caracteres: el PDF ya recorta solo al ancho
// de la columna (truncar), y el Excel lo muestra completo.
// V50: usa el mismo texto de la lista (antes decía "Presión intermedia: Sí"
// en vez de la presión, y los o-rings salían mal) y agrega "Cambió: ...".
function detalleMantenimiento(item) {
  const partes = [detalleMantenimientoTexto(item)];
  const cambios = cambiosTexto(item.componentes_cambios);
  if (cambios) partes.push(`Cambió: ${cambios}`);
  if (item.detalle?.trim()) partes.push(item.detalle.trim());
  return partes.join(" · ");
}

// `multiple`: true cuando el reporte combina más de una sección — en ese
// caso se antepone la etiqueta del tipo ("Salida — ", "Inspección — ") a
// la columna Código/Tipo para no confundir folios que se repiten entre
// tablas (cada sección tiene su propia numeración).
function filaComun(item, tabla, multiple) {
  let tipoLabel, codigoTipo, cantidad, detalle;
  // V132 (maqueta V172): en los llenados, si ya se facturó y el número de
  // factura (Facturación: llenados_tanques.facturado / factura_no). En las
  // otras secciones queda vacío.
  let factura = null;
  let facturado = null;
  let facturaNo = "";

  if (tabla === "salidas") {
    tipoLabel = "Salida";
    codigoTipo = item.articulo;
    cantidad = item.cantidad;
    detalle = item.motivo;
  } else if (tabla === "llenados_tanques") {
    tipoLabel = "Llenado";
    codigoTipo = "Llenados de tanque";
    cantidad = item.cantidad;
    detalle = item.tipo_gas;
    facturado = !!item.facturado;
    facturaNo = String(item.factura_no || "").trim();
    factura = facturado ? (facturaNo ? `No. ${facturaNo}` : "Facturado") : "Sin facturar";
  } else if (tabla === "inspecciones_visuales") {
    tipoLabel = "Inspección";
    codigoTipo = item.tanque_codigo_snapshot || "Tanque";
    cantidad = null;
    detalle = item.resultado;
  } else {
    tipoLabel = "Mantenimiento";
    codigoTipo = item.regulador_codigo_snapshot || "Regulador";
    cantidad = null;
    detalle = detalleMantenimiento(item);
  }

  return {
    folio: item.folio,
    fecha: formatFechaDDMMAAAA(item.created_at),
    codigoTipo: multiple ? `${tipoLabel} — ${codigoTipo}` : codigoTipo,
    usuario: item.full_name,
    motivoGas: detalle,
    cantidad,
    factura,
    facturado,
    facturaNo,
    _orden: new Date(item.created_at).getTime(),
  };
}

// V132 (maqueta V172, "quita el número de folio en ambos reportes, está de
// más" + "pon la factura antes de la fecha, la fecha que quede de último"):
// columnas que cambian según las secciones del reporte.
// - Factura: solo cuando hay llenados.
// - No. (folio): ya no sale en ningún reporte (él, sobre inspecciones y
//   mantenimientos: "sí, quítalo de ahí").
// - Fecha: siempre la última.
function columnasExtra(incluirOrTipo) {
  const incluir = typeof incluirOrTipo === "string" ? incluirDeTipo(incluirOrTipo) : incluirOrTipo || {};
  return {
    incluyeCantidad: !!(incluir.salidas || incluir.llenados),
    incluyeFactura: !!incluir.llenados,
  };
}

// Encabezado y fila para el Excel y el CSV (en el Excel la factura va sin
// "No." delante, para poder filtrar por número).
function encabezadoTabla(col1, col2, extra) {
  return [
    col1,
    "Cantidad",
    col2,
    "Usuario",
    ...(extra.incluyeFactura ? ["Factura"] : []),
    "Fecha",
  ];
}

function filaTabla(f, extra) {
  const factura = f.facturado === null || f.facturado === undefined ? "" : f.facturado ? f.facturaNo || "Facturado" : "Sin facturar";
  return [
    f.codigoTipo,
    f.cantidad ?? "—",
    f.motivoGas,
    f.usuario,
    ...(extra.incluyeFactura ? [factura] : []),
    f.fecha,
  ];
}

// Totales de llenados: por gas, total, y (V132) cuántos tanques ya están
// facturados y cuántos no.
function totalesLlenados(tanques) {
  const porGas = {};
  let facturados = 0;
  let sinFacturar = 0;
  for (const t of tanques || []) {
    const gas = t.tipo_gas || "Sin gas";
    const n = Number(t.cantidad || 0);
    porGas[gas] = (porGas[gas] || 0) + n;
    if (t.facturado) facturados += n;
    else sinFacturar += n;
  }
  return { porGas, total: facturados + sinFacturar, facturados, sinFacturar };
}

function escHTML(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function contarSecciones(datos) {
  return [
    datos.salidas?.length ? 1 : 0,
    datos.tanques?.length ? 1 : 0,
    datos.inspecciones?.length ? 1 : 0,
    datos.mantenimientos?.length ? 1 : 0,
  ].reduce((a, b) => a + b, 0);
}

function filasReporte(datos) {
  const multiple = contarSecciones(datos) > 1;
  return [
    ...(datos.salidas || []).map((s) => filaComun(s, "salidas", multiple)),
    ...(datos.tanques || []).map((t) => filaComun(t, "llenados_tanques", multiple)),
    ...(datos.inspecciones || []).map((i) => filaComun(i, "inspecciones_visuales", multiple)),
    ...(datos.mantenimientos || []).map((m) => filaComun(m, "mantenimientos_reguladores", multiple)),
  ].sort((a, b) => a._orden - b._orden);
}

// El título del reporte y los encabezados de las columnas "Código/Tipo" y
// "Motivo/Gas" cambian según qué secciones se pidieron — con una sola
// sección ya no hace falta la barra "/".
export function tituloReporte(incluirOrTipo) {
  const incluir = typeof incluirOrTipo === "string" ? incluirDeTipo(incluirOrTipo) : incluirOrTipo || {};
  const activas = SECCIONES.filter((s) => incluir[s.key]);

  if (activas.length === 0) return "Reporte";
  if (activas.length === SECCIONES.length) return "Reporte general";
  if (activas.length === 1) return `Reporte de ${activas[0].label.toLowerCase()}`;
  return `Reporte de ${activas.map((s) => s.label.toLowerCase()).join(", ")}`;
}

function columnasDinamicas(incluirOrTipo) {
  const incluir = typeof incluirOrTipo === "string" ? incluirDeTipo(incluirOrTipo) : incluirOrTipo || {};
  const activas = SECCIONES.filter((s) => incluir[s.key]).map((s) => s.key);

  if (activas.length === 1) {
    if (activas[0] === "salidas") return { col1: "Código", col2: "Motivo" };
    if (activas[0] === "llenados") return { col1: "Tipo", col2: "Gas" };
    if (activas[0] === "inspecciones") return { col1: "Tanque", col2: "Resultado" };
    if (activas[0] === "mantenimientos") return { col1: "Regulador", col2: "Detalle" };
  }
  return { col1: "Código/Tipo", col2: "Motivo/Gas/Detalle" };
}

export function construirXLSX(datos, { desde, hasta, tipo, incluir } = {}) {
  const activo = incluir || tipo;
  const wb = XLSX.utils.book_new();
  const filas = filasReporte(datos);
  const { col1, col2 } = columnasDinamicas(activo);
  const extra = columnasExtra(activo);

  const encabezado = encabezadoTabla(col1, col2, extra);
  const aoa = [
    ["GUS DIVE CENTER — " + tituloReporte(activo)],
    [desde && hasta ? `Del ${desde} al ${hasta}` : ""],
    [],
    encabezado,
    ...filas.map((f) => filaTabla(f, extra)),
  ];

  if (filas.length === 0) {
    aoa.push(["Sin datos en el rango elegido"]);
  }

  const hoja = XLSX.utils.aoa_to_sheet(aoa);
  hoja["!cols"] = [
    { wch: 26 },
    { wch: 10 },
    { wch: 16 },
    { wch: 20 },
    ...(extra.incluyeFactura ? [{ wch: 14 }] : []),
    { wch: 14 },
  ];
  const ultimaCol = encabezado.length - 1;
  hoja["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: ultimaCol } }, { s: { r: 1, c: 0 }, e: { r: 1, c: ultimaCol } }];

  // Mejor esfuerzo de estilo: la edición "community" de la librería xlsx
  // no siempre conserva los estilos de celda al escribir el archivo, pero
  // se dejan puestos por si el visor los respeta.
  const estiloTitulo = { font: { bold: true, sz: 14, color: { rgb: "36454F" } } };
  const estiloHeader = {
    font: { bold: true, color: { rgb: "FFFFFF" } },
    fill: { fgColor: { rgb: "36454F" } },
  };
  if (hoja["A1"]) hoja["A1"].s = estiloTitulo;
  encabezado.forEach((_, i) => {
    const ref = XLSX.utils.encode_cell({ r: 3, c: i });
    if (hoja[ref]) hoja[ref].s = estiloHeader;
  });

  XLSX.utils.book_append_sheet(wb, hoja, "Reporte");

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx", cellStyles: true });
}

export function construirCSV(datos, { tipo, incluir } = {}) {
  const activo = incluir || tipo;
  const filas = filasReporte(datos);
  const { col1, col2 } = columnasDinamicas(activo);
  const extra = columnasExtra(activo);
  const encabezado = encabezadoTabla(col1, col2, extra);

  const out = [encabezado, ...filas.map((f) => filaTabla(f, extra))];

  return out
    .map((fila) => fila.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function construirResumenHTML({ salidas, tanques, inspecciones, mantenimientos, desde, hasta, incluir, titulo }) {
  // Qué secciones se pidieron de verdad (Administración > Reporte semanal
  // por correo). Si no se pasa `incluir`, se asume todo incluido
  // (compatibilidad hacia atrás).
  const secciones = incluir || { salidas: true, llenados: true, inspecciones: true, mantenimientos: true };

  // V132 (maqueta V171, "A"): el correo traía dos formatos (su propia tabla,
  // solo de salidas, y el PDF adjunto). Ahora el cuerpo del correo es igual
  // que el PDF: la misma tabla con las mismas columnas y todas las
  // secciones marcadas, y los totales de llenados. El PDF se sigue
  // adjuntando para imprimir o guardar.
  const filas = filasReporte({ salidas, tanques, inspecciones, mantenimientos });
  const { col1, col2 } = columnasDinamicas(secciones);
  const extra = columnasExtra(secciones);
  const cols = [
    { key: "codigoTipo", label: col1 },
    ...(extra.incluyeCantidad ? [{ key: "cantidad", label: "Cantidad", derecha: true }] : []),
    { key: "motivoGas", label: col2 },
    { key: "usuario", label: "Usuario" },
    ...(extra.incluyeFactura ? [{ key: "factura", label: "Factura" }] : []),
    { key: "fecha", label: "Fecha" },
  ];

  const valor = (f, key) => {
    if (key === "cantidad") return f.cantidad === null || f.cantidad === undefined ? "—" : f.cantidad;
    if (key === "folio") return f.folio === null || f.folio === undefined ? "" : `#${f.folio}`;
    return f[key] ?? "";
  };

  const th = cols
    .map(
      (c) =>
        `<th style="background:#36454f;color:#fff;text-align:${c.derecha ? "right" : "left"};padding:6px 8px;font-size:12px;white-space:nowrap;">${escHTML(c.label)}</th>`
    )
    .join("");
  const trs = filas
    .map((f, i) => {
      const fondo = i % 2 === 1 ? "background:#f5f7f9;" : "";
      const tds = cols
        .map((c) => {
          const rojo = c.key === "factura" && f.facturado === false;
          return `<td style="${fondo}padding:6px 8px;border-bottom:1px solid #eef1f4;font-size:12px;text-align:${c.derecha ? "right" : "left"};${rojo ? "color:#b03a2e;font-weight:bold;" : ""}">${escHTML(valor(f, c.key))}</td>`;
        })
        .join("");
      return `<tr>${tds}</tr>`;
    })
    .join("");

  const hayAlgo = !!(secciones.salidas || secciones.llenados || secciones.inspecciones || secciones.mantenimientos);
  const tabla = !hayAlgo
    ? "<p>No hay secciones marcadas para este reporte (revisa Administración &gt; Reporte semanal por correo).</p>"
    : filas.length === 0
      ? "<p>Sin datos en el rango elegido.</p>"
      : `<div style="overflow-x:auto;"><table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;"><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table></div>`;

  // Totales de llenados, como en el PDF.
  let totales = "";
  if (secciones.llenados && (tanques || []).length > 0) {
    const tot = totalesLlenados(tanques);
    const fila = (label, n, estilo = "") =>
      `<tr><td style="padding:2px 16px 2px 0;font-size:12px;${estilo}">${escHTML(label)}</td><td style="padding:2px 0;font-size:12px;font-weight:bold;text-align:right;${estilo}">${n}</td></tr>`;
    const rojo = tot.sinFacturar > 0 ? "color:#b03a2e;" : "";
    totales = `
      <div style="margin-top:14px;font-size:12px;font-weight:bold;color:#36454f;">Totales de llenados</div>
      <table cellpadding="0" cellspacing="0" style="margin-top:4px;">
        ${Object.entries(tot.porGas)
          .map(([gas, n]) => fila(`${gas}:`, n))
          .join("")}
        ${fila("Total:", tot.total, "border-top:1px solid #9aa8b4;color:#36454f;")}
        ${fila("Facturados:", tot.facturados)}
        ${fila("Sin facturar:", tot.sinFacturar, rojo)}
      </table>`;
  }

  // Encabezado con logo: usa una tabla (no flex/absolute) a propósito --
  // en un correo, una celda de ancho fijo para el logo y otra que fluye
  // para el texto nunca se encima.
  let logoDataUri = null;
  try {
    const logoPath = path.join(process.cwd(), "public", "logo-gus-icon.png");
    logoDataUri = "data:image/png;base64," + fs.readFileSync(logoPath).toString("base64");
  } catch {
    logoDataUri = null;
  }

  const encabezado = `
    <table cellpadding="0" cellspacing="0" style="width:100%;background:#36454f;border-radius:8px 8px 0 0;">
      <tr>
        ${
          logoDataUri
            ? `<td style="width:56px;padding:14px 0 14px 16px;vertical-align:middle;"><img src="${logoDataUri}" height="32" style="display:block;height:32px;width:auto;" alt="Gus Dive"></td>`
            : ""
        }
        <td style="padding:14px 16px;vertical-align:middle;">
          <div style="font-family:sans-serif;color:#fff;font-size:16px;font-weight:bold;">${titulo || "Reporte semanal — Gus Dive"}</div>
          <div style="font-family:sans-serif;color:#d5dde2;font-size:12px;margin-top:2px;">Del ${desde} al ${hasta}</div>
        </td>
      </tr>
    </table>
  `;

  return `
    <div style="font-family: sans-serif; color: #1a2733;">
      ${encabezado}
      <div style="padding:16px;">
        ${tabla}
        ${totales}
        <p style="margin-top:20px;font-size:12px;color:#5c6b78;">Adjunto va el mismo reporte en PDF (para imprimir o guardar) y en Excel.</p>
      </div>
    </div>
  `;
}

// ============================================================
// PDF con membrete: banda navy arriba con el logo GUS + título, y una
// tabla con encabezado navy y filas alternadas debajo. Usa pdf-lib
// (funciona en una función serverless de Vercel sin navegador headless).
// ============================================================
export async function construirPDF(datos, { desde, hasta, tipo, incluir } = {}) {
  const activo = incluir || tipo;
  const filas = filasReporte(datos);
  const { col1, col2 } = columnasDinamicas(activo);
  const titulo = tituloReporte(activo);

  // Salidas y Llenados son las únicas secciones con una cantidad numérica
  // real (filaComun deja `cantidad = null` en inspecciones/mantenimientos).
  // Si el reporte no incluye ninguna de las dos, la columna "Cantidad"
  // saldría con "—" en todas las filas — se omite y su ancho se reparte
  // entre las demás columnas.
  const incluirNormalizado = typeof activo === "string" ? incluirDeTipo(activo) : activo || {};
  const extra = columnasExtra(activo);
  const incluyeCantidad = extra.incluyeCantidad;

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let logoImg = null;
  try {
    const logoPath = path.join(process.cwd(), "public", "logo-gus-icon.png");
    const logoBytes = fs.readFileSync(logoPath);
    logoImg = await pdfDoc.embedPng(logoBytes);
  } catch {
    logoImg = null;
  }

  const PAGE_W = 595.28; // A4
  const PAGE_H = 841.89;
  const MARGIN = 36;
  const BAND_H = 70;
  const ROW_H = 20;
  const HEADER_ROW_H = 22;
  // V132: Factura antes de la Fecha, la Fecha de última y sin "No." (ver
  // columnasExtra). La primera columna se queda con
  // el ancho que sobra.
  const COLS = [
    { key: "codigoTipo", label: col1, w: 0, align: "left" }, // ancho restante
    ...(incluyeCantidad ? [{ key: "cantidad", label: "Cantidad", w: 52, align: "right" }] : []),
    // "Motivo/Gas/Detalle" (reporte de varias secciones) necesita más ancho.
    { key: "motivoGas", label: col2, w: !incluyeCantidad ? 148 : extra.incluyeFactura ? (col2.length > 8 ? 100 : 80) : 110, align: "left" },
    { key: "usuario", label: "Usuario", w: extra.incluyeFactura ? 88 : 110, align: "left" },
    ...(extra.incluyeFactura ? [{ key: "factura", label: "Factura", w: 78, align: "left" }] : []),
    { key: "fecha", label: "Fecha", w: 62, align: "left" },
  ];
  const tableW = PAGE_W - MARGIN * 2;
  const usedW = COLS.reduce((acc, c) => acc + c.w, 0);
  COLS[0].w = tableW - usedW;

  // Arreglo del encimado logo/título: el logo ya no fuerza un ancho fijo
  // de texto — el texto arranca a un gap fijo DESPUÉS del ancho real del
  // logo (con un tope máximo para que un logo muy ancho no empuje el
  // título fuera de la banda), en vez de asumir que el logo siempre cabe
  // en 60pt como antes (eso era lo que causaba el encimado).
  const LOGO_H = 32;
  const LOGO_MAX_W = 90;
  const TEXTO_GAP = 14;
  let logoW = 0;
  if (logoImg) {
    logoW = Math.min((logoImg.width / logoImg.height) * LOGO_H, LOGO_MAX_W);
  }
  const textoX = MARGIN + (logoImg ? logoW + TEXTO_GAP : 0);
  const textoMaxW = PAGE_W - MARGIN - textoX;

  function nuevaPagina() {
    const page = pdfDoc.addPage([PAGE_W, PAGE_H]);

    // Banda navy con logo + título
    page.drawRectangle({ x: 0, y: PAGE_H - BAND_H, width: PAGE_W, height: BAND_H, color: rgb(NAVY.r, NAVY.g, NAVY.b) });

    if (logoImg) {
      page.drawImage(logoImg, {
        x: MARGIN,
        y: PAGE_H - BAND_H / 2 - LOGO_H / 2,
        width: logoW,
        height: LOGO_H,
      });
    }

    page.drawText(truncar(titulo, textoMaxW + 12, fontBold, 16), {
      x: textoX,
      y: PAGE_H - 30,
      size: 16,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`${desde} a ${hasta}`, {
      x: textoX,
      y: PAGE_H - 48,
      size: 10,
      font: fontRegular,
      color: rgb(0.85, 0.88, 0.9),
    });

    return page;
  }

  function dibujarEncabezadoTabla(page, y) {
    page.drawRectangle({
      x: MARGIN,
      y: y - HEADER_ROW_H,
      width: tableW,
      height: HEADER_ROW_H,
      color: rgb(NAVY.r, NAVY.g, NAVY.b),
    });
    let x = MARGIN;
    for (const col of COLS) {
      page.drawText(truncar(col.label, col.w, fontBold, 9), {
        x: x + 6,
        y: y - HEADER_ROW_H + 7,
        size: 9,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
      x += col.w;
    }
    return y - HEADER_ROW_H;
  }

  let page = nuevaPagina();
  let y = PAGE_H - BAND_H - 24;
  y = dibujarEncabezadoTabla(page, y);

  if (filas.length === 0) {
    page.drawText("Sin datos en el rango elegido.", {
      x: MARGIN + 6,
      y: y - 18,
      size: 10,
      font: fontRegular,
      color: rgb(0.2, 0.2, 0.2),
    });
  }

  filas.forEach((f, i) => {
    if (y - ROW_H < MARGIN) {
      page = nuevaPagina();
      y = PAGE_H - BAND_H - 24;
      y = dibujarEncabezadoTabla(page, y);
    }

    if (i % 2 === 1) {
      page.drawRectangle({
        x: MARGIN,
        y: y - ROW_H,
        width: tableW,
        height: ROW_H,
        color: rgb(0.96, 0.97, 0.98),
      });
    }

    let x = MARGIN;
    const valores = {
      folio: f.folio === null || f.folio === undefined ? "" : `#${f.folio}`,
      factura: f.factura || "",
      fecha: f.fecha,
      codigoTipo: f.codigoTipo || "",
      usuario: f.usuario || "",
      motivoGas: f.motivoGas || "",
      cantidad: f.cantidad === null || f.cantidad === undefined ? "—" : String(f.cantidad),
    };

    for (const col of COLS) {
      const texto = truncar(String(valores[col.key] ?? ""), col.w, fontRegular, 8.5);
      const textW = fontRegular.widthOfTextAtSize(texto, 8.5);
      const tx = col.align === "right" ? x + col.w - textW - 6 : x + 6;
      const sinFacturar = col.key === "factura" && f.facturado === false;
      page.drawText(texto, {
        x: tx,
        y: y - ROW_H + 6,
        size: 8.5,
        font: sinFacturar ? fontBold : fontRegular,
        color: sinFacturar ? rgb(0.69, 0.23, 0.18) : rgb(0.1, 0.15, 0.2),
      });
      x += col.w;
    }

    // línea inferior de la fila
    page.drawLine({
      start: { x: MARGIN, y: y - ROW_H },
      end: { x: MARGIN + tableW, y: y - ROW_H },
      thickness: 0.5,
      color: rgb(0.87, 0.9, 0.92),
    });

    y -= ROW_H;
  });

  // Totales por gas al final (solo cuando hay llenados)
  if (incluirNormalizado.llenados && datos.tanques && datos.tanques.length > 0) {
    const tot = totalesLlenados(datos.tanques);
    const mapa = tot.porGas;
    const total = tot.total;

    const TOTAL_H = 22;
    const TOTAL_ROW_H = 18;
    const gasKeys = Object.keys(mapa);
    const totalRows = gasKeys.length + 3; // 1 por gas + total general + facturados + sin facturar
    const bloqueH = TOTAL_H + totalRows * TOTAL_ROW_H + 8;

    if (y - bloqueH < MARGIN) {
      page = nuevaPagina();
      y = PAGE_H - BAND_H - 24;
    }

    y -= 14;
    page.drawText("Totales de llenados", {
      x: MARGIN + 6,
      y: y - 14,
      size: 9,
      font: fontBold,
      color: rgb(NAVY.r, NAVY.g, NAVY.b),
    });
    y -= TOTAL_H;

    for (const [gas, cant] of Object.entries(mapa)) {
      page.drawText(`${gas}:`, {
        x: MARGIN + 16,
        y: y - TOTAL_ROW_H + 6,
        size: 9,
        font: fontRegular,
        color: rgb(0.1, 0.15, 0.2),
      });
      page.drawText(String(cant), {
        x: MARGIN + 110,
        y: y - TOTAL_ROW_H + 6,
        size: 9,
        font: fontBold,
        color: rgb(0.1, 0.15, 0.2),
      });
      y -= TOTAL_ROW_H;
    }

    page.drawLine({
      start: { x: MARGIN + 16, y: y - 2 },
      end: { x: MARGIN + 140, y: y - 2 },
      thickness: 0.5,
      color: rgb(0.6, 0.65, 0.7),
    });
    y -= 4;
    page.drawText("Total:", {
      x: MARGIN + 16,
      y: y - TOTAL_ROW_H + 6,
      size: 9,
      font: fontBold,
      color: rgb(NAVY.r, NAVY.g, NAVY.b),
    });
    page.drawText(String(total), {
      x: MARGIN + 110,
      y: y - TOTAL_ROW_H + 6,
      size: 9,
      font: fontBold,
      color: rgb(NAVY.r, NAVY.g, NAVY.b),
    });
    y -= TOTAL_ROW_H;

    // V132: cuántos tanques ya están facturados y cuántos no.
    for (const [label, n, rojo] of [
      ["Facturados:", tot.facturados, false],
      ["Sin facturar:", tot.sinFacturar, true],
    ]) {
      const color = rojo && n > 0 ? rgb(0.69, 0.23, 0.18) : rgb(0.1, 0.15, 0.2);
      page.drawText(label, { x: MARGIN + 16, y: y - TOTAL_ROW_H + 6, size: 9, font: fontRegular, color });
      page.drawText(String(n), { x: MARGIN + 110, y: y - TOTAL_ROW_H + 6, size: 9, font: fontBold, color });
      y -= TOTAL_ROW_H;
    }
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

// ============================================================
// Reportes automáticos con varios envíos (V12) -- usado por el cron
// semanal (app/api/cron/reporte-semanal) y por "Reporte instantáneo"
// (app/api/reportes/enviar-ahora), que comparten toda esta lógica.
// ============================================================

// Normaliza app_config.reporte_configs (la lista de envíos, cada uno con
// su propia lista de destinatarios y sus propias secciones) a la forma
// que usa obtenerDatosReporte/construirPDF/construirXLSX. Si todavía no
// hay ningún envío configurado (proyecto nuevo, o no había nada que
// migrar), cae de vuelta a la variable de entorno REPORT_EMAIL_TO con las
// secciones por defecto -- para no dejar de mandar el reporte antes de
// que alguien lo configure desde Reportes.
export function obtenerEnviosConfigurados(config) {
  const configs = Array.isArray(config?.reporte_configs) ? config.reporte_configs : [];

  // V111 ("176. sí"): Alquiler tiene sus propios envíos (app: "alquiler"), que
  // llevan solo el reporte de alquileres.
  // V117 ("248. ok"; él: "si no quiero que salga el reporte de alquiler por
  // ahora, como el app aún no está en función no pinta nada"): se quitó el
  // puente de la V111 (los envíos de App Interno ya no meten alquileres). El
  // reporte de alquiler solo sale si hay correos en Alquiler › Más › Correos
  // automáticos.
  const envios = configs
    .map((c, indice) =>
      c?.app === "alquiler"
        ? {
            indice,
            app: "alquiler",
            destinatarios: Array.isArray(c?.destinatarios) ? c.destinatarios.filter(Boolean) : [],
            incluir: { salidas: false, llenados: false, inspecciones: false, mantenimientos: false, alquileres: true },
          }
        : {
            indice,
            app: "interno",
            destinatarios: Array.isArray(c?.destinatarios) ? c.destinatarios.filter(Boolean) : [],
            incluir: {
              salidas: c?.detalles?.salidas !== false,
              llenados: c?.detalles?.llenados !== false,
              inspecciones: !!c?.detalles?.inspecciones,
              mantenimientos: !!c?.detalles?.mantenimientos,
              // V117: los alquileres ya no van en el reporte de App Interno (ver arriba).
              alquileres: false,
            },
          }
    )
    .filter((e) => e.destinatarios.length > 0);

  if (envios.length > 0) return envios;

  const fallback = (process.env.REPORT_EMAIL_TO || "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  if (fallback.length === 0) return [];

  return [
    {
      destinatarios: fallback,
      incluir: { salidas: true, llenados: true, inspecciones: false, mantenimientos: false, alquileres: false },
    },
  ];
}

// Manda un correo por cada envío (destinatarios propios + secciones
// propias). Un envío que falla (Resend, o un error consultando sus datos)
// no tumba a los demás -- se reporta aparte en `errores`.
export async function enviarReportesConfigurados(supabase, envios, { asunto, desde, hasta }) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const resultados = [];
  const errores = [];

  for (const envio of envios) {
    const { incluir, destinatarios } = envio;
    const incluyeApp = !!(incluir.salidas || incluir.llenados || incluir.inspecciones || incluir.mantenimientos);
    const incluyeAlq = !!incluir.alquileres;
    if (!incluyeApp && !incluyeAlq) {
      continue;
    }

    // V91 (maqueta v91 "6", aprobada): el bloque de Alquiler de la semana.
    let bloqueAlq = "";
    if (incluyeAlq) {
      try {
        const datosAlq = await cargarTodo(supabase);
        const nombres = new Map((datosAlq.buzos || []).map((b) => [b.id, b.nombre]));
        const resumen = resumenSemana(datosAlq.alquileres, { desde, hasta });
        bloqueAlq = htmlSemanaAlquiler(resumen, { nombreDe: (a) => nombres.get(a.buzoId) || "Sin nombre" });
      } catch (err) {
        errores.push(`${destinatarios.join(", ")} (Alquiler): ${err?.message || String(err)}`);
        if (!incluyeApp) continue;
      }
    }

    let html = "";
    let attachments = [];
    if (incluyeApp) {
      let datos;
      try {
        datos = await obtenerDatosReporte(supabase, { incluir, desde, hasta });
      } catch (err) {
        errores.push(`${destinatarios.join(", ")}: ${err?.message || String(err)}`);
        continue;
      }

      const [pdfBuffer, xlsxBuffer] = await Promise.all([
        construirPDF(datos, { desde, hasta, incluir }),
        Promise.resolve(construirXLSX(datos, { desde, hasta, incluir })),
      ]);
      // El encabezado del correo decía siempre "Reporte semanal", también
      // en el "Reporte instantáneo" (arreglado junto con el detalle de
      // mantenimientos, V29) -- ahora usa el mismo nombre que el asunto.
      html = construirResumenHTML({ ...datos, desde, hasta, incluir, titulo: asunto });
      attachments = [
        { filename: `gus-dive-reporte_${desde}_a_${hasta}.pdf`, content: pdfBuffer.toString("base64") },
        { filename: `gus-dive-reporte_${desde}_a_${hasta}.xlsx`, content: xlsxBuffer.toString("base64") },
      ];
    }
    html += bloqueAlq;
    if (!incluyeApp) {
      html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;margin:0 auto;padding:16px;">${html}</div>`;
    }

    const { error } = await resend.emails.send({
      from: process.env.REPORT_EMAIL_FROM || "Gus Dive <onboarding@resend.dev>",
      to: destinatarios,
      subject: `${asunto} (${desde} a ${hasta})`,
      html,
      ...(attachments.length ? { attachments } : {}),
    });

    if (error) {
      errores.push(`${destinatarios.join(", ")}: ${error?.message || error?.name || JSON.stringify(error)}`);
      continue;
    }

    resultados.push({ destinatarios: destinatarios.length });
  }

  return { resultados, errores };
}

// Datos ya listos para el modal de "Ver reporte" (app/reportes/form-client.js)
// -- mismo cálculo de filas/columnas que el PDF y el Excel, para que la
// vista previa sea fiel a lo que se descarga o se manda por correo.
export function construirVistaPrevia(datos, { desde, hasta, tipo, incluir } = {}) {
  const activo = incluir || tipo;
  const filas = filasReporte(datos);
  const { col1, col2 } = columnasDinamicas(activo);
  const incluirNormalizado = typeof activo === "string" ? incluirDeTipo(activo) : activo || {};
  const extra = columnasExtra(activo);
  const incluyeCantidad = extra.incluyeCantidad;

  // Totales por gas (y, V132, facturados / sin facturar): solo cuando el
  // reporte incluye llenados
  let totalesPorGas = null;
  if (incluirNormalizado.llenados && datos.tanques && datos.tanques.length > 0) {
    totalesPorGas = totalesLlenados(datos.tanques);
  }

  return {
    titulo: tituloReporte(activo),
    desde,
    hasta,
    col1,
    col2,
    incluyeCantidad,
    incluyeFactura: extra.incluyeFactura,
    totalesPorGas,
    filas: filas.map((f) => ({
      folio: f.folio,
      fecha: f.fecha,
      codigoTipo: f.codigoTipo,
      cantidad: f.cantidad,
      motivoGas: f.motivoGas,
      usuario: f.usuario,
      factura: f.factura,
      facturado: f.facturado,
    })),
  };
}

function truncar(texto, colWidth, font, size) {
  const maxW = colWidth - 12;
  if (font.widthOfTextAtSize(texto, size) <= maxW) return texto;
  let t = texto;
  while (t.length > 1 && font.widthOfTextAtSize(t + "…", size) > maxW) {
    t = t.slice(0, -1);
  }
  return t + "…";
}
