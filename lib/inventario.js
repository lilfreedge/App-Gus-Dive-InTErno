// V134: Inventario ADMcloud. Leer el Excel que exporta ADM Cloud
// (Reportes › Inventario › Existencia por ubicación) y las cuentas del conteo.
// Columnas de ese reporte (16-dic-2026): Línea de Negocio, Marca, Código (SKU),
// Descripción, Ubicación, Existencia, Unidad, Costo Promedio, Total.

export const PASOS_ADM = [
  "Entra a ADM Cloud.",
  "Ve a Reportes › Inventario › Existencia por ubicación.",
  "En Ubicación pon Tienda.",
  "Exporta a Excel.",
  "Sube ese Excel aquí, en Nuevo conteo.",
];

export function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Qué columna es cada dato, por el nombre del encabezado.
const CAMPOS = [
  { k: "codigo", prueba: (h) => /codigo|sku/.test(h), requerido: true, nombre: "Código" },
  { k: "descripcion", prueba: (h) => /descrip/.test(h), requerido: true, nombre: "Descripción" },
  { k: "existencia", prueba: (h) => /existencia|cantidad|stock/.test(h), requerido: true, nombre: "Existencia" },
  { k: "costo", prueba: (h) => /costo/.test(h), nombre: "Costo" },
  { k: "linea", prueba: (h) => /linea/.test(h), nombre: "Línea" },
  { k: "marca", prueba: (h) => /marca/.test(h), nombre: "Marca" },
  { k: "ubicacion", prueba: (h) => /ubicacion|almacen/.test(h), nombre: "Ubicación" },
  { k: "unidad", prueba: (h) => /^unidad/.test(h), nombre: "Unidad" },
];
export const CAMPOS_REQUERIDOS = CAMPOS.filter((c) => c.requerido);

// filas = arreglo de arreglos (la hoja tal cual). Devuelve dónde está el
// encabezado, los nombres de las columnas y qué columna es cada dato.
export function detectarColumnas(filas) {
  let fila = -1;
  for (let i = 0; i < Math.min(filas.length, 20); i++) {
    if ((filas[i] || []).some((c) => /codigo|sku/.test(normalizar(c)))) {
      fila = i;
      break;
    }
  }
  if (fila === -1) fila = 0;
  const encabezados = (filas[fila] || []).map((c) => String(c ?? "").trim());
  const mapa = {};
  for (const campo of CAMPOS) {
    let idx = -1;
    encabezados.forEach((h, i) => {
      if (idx !== -1) return;
      if (Object.values(mapa).includes(i)) return;
      if (campo.prueba(normalizar(h))) idx = i;
    });
    // Costo: si hay "Costo Promedio", ese.
    if (campo.k === "costo") {
      const prom = encabezados.findIndex((h) => /costo.*promedio/.test(normalizar(h)));
      if (prom !== -1) idx = prom;
    }
    if (idx !== -1) mapa[campo.k] = idx;
  }
  const faltan = CAMPOS_REQUERIDOS.filter((c) => mapa[c.k] === undefined).map((c) => c.nombre);
  return { fila, encabezados, mapa, faltan };
}

function numero(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  const n = Number(String(v).replace(/[^0-9.,-]/g, "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

// Los artículos del Excel. Si viene más de una ubicación, `ubicacion` escoge
// una. Un mismo código repetido en la misma ubicación se suma.
export function leerArticulos(filas, { fila, mapa }, ubicacion = null) {
  const porCodigo = new Map();
  for (let i = fila + 1; i < filas.length; i++) {
    const r = filas[i] || [];
    const codigo = String(r[mapa.codigo] ?? "").trim();
    if (!codigo) continue;
    const ubi = mapa.ubicacion !== undefined ? String(r[mapa.ubicacion] ?? "").trim() : "";
    if (ubicacion && ubi !== ubicacion) continue;
    const existencia = numero(r[mapa.existencia]) ?? 0;
    const previo = porCodigo.get(codigo);
    if (previo) {
      previo.existencia += existencia;
      continue;
    }
    porCodigo.set(codigo, {
      codigo,
      descripcion: String(r[mapa.descripcion] ?? "").trim() || null,
      existencia,
      costo: mapa.costo !== undefined ? numero(r[mapa.costo]) : null,
      linea: mapa.linea !== undefined ? String(r[mapa.linea] ?? "").trim() || null : null,
      marca: mapa.marca !== undefined ? String(r[mapa.marca] ?? "").trim() || null : null,
      unidad: mapa.unidad !== undefined ? String(r[mapa.unidad] ?? "").trim() || null : null,
      ubicacion: ubi || null,
    });
  }
  return [...porCodigo.values()];
}

// Las ubicaciones que trae el archivo (para avisar si trae más de una).
export function ubicacionesDe(filas, { fila, mapa }) {
  if (mapa.ubicacion === undefined) return [];
  const set = new Set();
  for (let i = fila + 1; i < filas.length; i++) {
    const r = filas[i] || [];
    if (!String(r[mapa.codigo] ?? "").trim()) continue;
    const u = String(r[mapa.ubicacion] ?? "").trim();
    if (u) set.add(u);
  }
  return [...set];
}

// Busca por código, descripción o marca; todas las palabras.
export function coincide(item, q) {
  const palabras = normalizar(q).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const texto = normalizar(`${item.codigo} ${item.descripcion || ""} ${item.marca || ""}`);
  return palabras.every((p) => texto.includes(p));
}

// Diferencia de un artículo ya contado.
export function estadoItem(it) {
  if (it.contado === null || it.contado === undefined) return { e: "sin" };
  const dif = Number(it.contado) - Number(it.existencia || 0);
  const valor = it.costo !== null && it.costo !== undefined ? dif * Number(it.costo) : null;
  return { e: dif < 0 ? "falta" : dif > 0 ? "sobra" : "igual", dif, valor };
}

export function resumen(items) {
  let contados = 0;
  let faltan = 0;
  let sobran = 0;
  let iguales = 0;
  let valorFalta = 0;
  let valorSobra = 0;
  for (const it of items) {
    const s = estadoItem(it);
    if (s.e === "sin") continue;
    contados++;
    if (s.e === "falta") {
      faltan++;
      valorFalta += s.valor || 0;
    } else if (s.e === "sobra") {
      sobran++;
      valorSobra += s.valor || 0;
    } else iguales++;
  }
  return { total: items.length, contados, faltan, sobran, iguales, valorFalta, valorSobra, neto: valorFalta + valorSobra };
}

export function pesos(n) {
  const v = Math.round(Number(n) || 0);
  return `${v < 0 ? "-" : ""}RD$ ${Math.abs(v).toLocaleString("es-DO")}`;
}

export function cantidad(n) {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : v.toLocaleString("es-DO", { maximumFractionDigits: 2 });
}

// Las filas del Excel de ajustes: lo que tiene diferencia (y lo que no
// estaba en ADM), para ponerlo en ADM.
export function filasAjustes(items) {
  return items
    .filter((it) => {
      const s = estadoItem(it);
      return s.e === "falta" || s.e === "sobra";
    })
    .map((it) => {
      const s = estadoItem(it);
      return [
        it.codigo,
        it.descripcion || "",
        Number(it.existencia) || 0,
        Number(it.contado) || 0,
        s.dif,
        it.costo ?? "",
        s.valor ?? "",
        it.contado_por_nombre || "",
        it.agregado ? "No está en ADM" : "",
      ];
    });
}

export const ENCABEZADO_AJUSTES = [
  "Código",
  "Descripción",
  "Existencia ADM",
  "Contado",
  "Diferencia",
  "Costo promedio",
  "Valor de la diferencia",
  "Contó",
  "Nota",
];

export function nombreConteoDeHoy(fecha = new Date()) {
  const mes = fecha.toLocaleDateString("es-DO", { month: "long" });
  return `Conteo de ${mes} ${fecha.getFullYear()}`;
}

// Error de Supabase porque todavía no se corrió el SQL de la V134.
export function faltaSQLInventario(error) {
  if (!error) return false;
  const msg = `${error.message || ""} ${error.details || ""}`;
  return error.code === "42P01" || error.code === "PGRST205" || /inv_conteos|inv_items|does not exist|could not find the table/i.test(msg);
}
