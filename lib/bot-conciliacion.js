import { codigosDeOrden, esCotizacion, facturaValida } from "@/lib/conciliacion";

// V151 (maqueta V191, "1. aprobado", 28-dic): lo que Bot Gus compara. Reglas
// fijas, sin inteligencia artificial; si tiene duda, no concilia. Este archivo no
// habla con ADM ni con la base (eso está en lib/adm.js y lib/bot-revisar.js),
// así que también lo usa la pantalla.

const limpio = (x) => String(x ?? "").trim();
const sinAcentos = (x) =>
  limpio(x)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const numeroDeOrdenTexto = (o) => limpio(o?.no_orden_fisico ?? o?.folio);
export const claveFacturaTexto = (f) => limpio(f).toUpperCase();

// "REG-5126", "reg 5126" y "REG5126" son el mismo código.
export const codigoNormal = (c) => sinAcentos(c).toUpperCase().replace(/[^A-Z0-9]/g, "");

// "2040", "Fact. 2040", "FAC-2040" y "00002040" son la misma factura; "2040" y
// "12040" no. Si los dos traen letras (serie), tienen que ser las mismas.
export function mismoNumero(a, b) {
  const partes = (t) => {
    const x = sinAcentos(t).toUpperCase().replace(/^\s*(FACTURA|FACT|FAC|F)\.?\s*(NO\.?)?[\s#-]*(?=\d)/, "");
    return { numero: (x.match(/(\d+)\D*$/)?.[1] || "").replace(/^0+(?=\d)/, ""), letras: x.replace(/[^A-Z]/g, "") };
  };
  const x = partes(a);
  const y = partes(b);
  if (!x.numero || x.numero !== y.numero) return false;
  return !x.letras || !y.letras || x.letras === y.letras;
}

// ¿Es el mismo cliente? Todas las palabras del nombre más corto tienen que estar
// en el otro ("Juan Pérez" = "PEREZ MONTAS, JUAN"). Con una sola palabra tiene que
// ser igual. Lo que va entre paréntesis en la orden ("(Info. Gustavo)") no cuenta.
const RELLENO = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y", "SR", "SRA", "SRL", "SA", "SAS", "EIRL"]);
function palabras(n) {
  const base = sinAcentos(n).toUpperCase();
  const sin = base.replace(/\([^)]*\)/g, " ");
  const t = (sin.replace(/[^A-Z0-9]+/g, " ").trim() ? sin : base).replace(/\bS\.?\s*R\.?\s*L\b\.?/g, " SRL ").replace(/\bS\.?\s*A\b\.?/g, " SA ");
  return [...new Set(t.replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter((p) => p && !RELLENO.has(p)))];
}
export function mismoCliente(a, b) {
  const x = palabras(a);
  const y = palabras(b);
  if (!x.length || !y.length) return false;
  const [corto, largo] = x.length <= y.length ? [x, y] : [y, x];
  if (corto.length === 1) return largo.length === 1 && corto[0] === largo[0];
  return corto.every((p) => largo.includes(p));
}

// Si cambian la factura o los códigos después de la revisión, lo que dijo el bot
// ya no vale.
export function huellaOrden(o) {
  return `${claveFacturaTexto(o?.factura)}|${codigosDeOrden(o)
    .map((c) => codigoNormal(c.codigo))
    .sort()
    .join(",")}`;
}
export function resultadoBot(o) {
  const r = o?.conciliacion_bot;
  if (!r || typeof r !== "object" || r.huella !== huellaOrden(o)) return null;
  return r;
}

// ¿Por qué el bot no revisa esta orden? (null si la revisa).
export function motivoSalto(o) {
  if (!facturaValida(o?.factura, o?.cotizacion)) return esCotizacion(o) ? "cotizacion" : "sin_factura";
  if (!codigosDeOrden(o).length) return "sin_codigos";
  return null;
}

const veces = (n) => (n === 1 ? "1 vez" : `${n} veces`);

// Compara las órdenes de una factura con la factura de ADM.
//   ordenes:  todas las órdenes entregadas con ese No. de factura (también las
//             que ya estaban conciliadas: sus códigos también tienen que estar).
//   facturas: lo que se encontró en ADM (ver normalizarFactura en lib/adm.js).
// Devuelve { estado: "cuadra" | "no_cuadra", nota, lineas, extras, clienteOrden,
//            clienteAdm, clienteBien, sinAnulada }.
export function comparar(ordenes, facturas) {
  const numero = limpio(ordenes[0]?.factura);
  const clientes = [...new Set(ordenes.map((o) => limpio(o.cliente_nombre_snapshot)).filter(Boolean))];
  const base = { factura: numero, clienteOrden: clientes.join(" / "), clienteAdm: "", clienteBien: null, lineas: [], extras: [], sinAnulada: false };

  const pide = new Map();
  for (const o of ordenes) {
    for (const c of codigosDeOrden(o)) {
      const k = codigoNormal(c.codigo) || c.codigo;
      const v = pide.get(k) || { codigo: c.codigo, descripcion: c.descripcion, orden: 0 };
      v.orden += 1;
      pide.set(k, v);
    }
  }
  const lineasSinAdm = [...pide.values()].map((v) => ({ ...v, adm: 0, bien: false }));

  if (!facturas.length) return { ...base, estado: "no_cuadra", lineas: lineasSinAdm, nota: `No encontré la factura ${numero} en ADM.` };

  const una = (f) => {
    const cobra = new Map();
    for (const l of f.lineas) {
      const k = codigoNormal(l.codigo);
      const v = cobra.get(k || `n:${l.nombre}`) || { codigo: l.codigo, descripcion: l.nombre, cantidad: 0 };
      v.cantidad += l.cantidad;
      cobra.set(k || `n:${l.nombre}`, v);
    }
    const lineas = [...pide.entries()].map(([k, v]) => {
      const adm = cobra.get(k)?.cantidad || 0;
      return { ...v, adm, bien: adm >= v.orden };
    });
    const extras = [...cobra.entries()]
      .map(([k, v]) => ({ codigo: v.codigo, descripcion: v.descripcion, cantidad: v.cantidad - (pide.get(k)?.orden || 0), repetido: pide.has(k) }))
      .filter((x) => x.cantidad > 0);
    const clienteBien = !!clientes.length && clientes.every((c) => mismoCliente(c, f.cliente));
    const r = { ...base, clienteAdm: f.cliente, clienteBien, lineas, extras, sinAnulada: f.anulada === null };
    if (f.anulada) return { ...r, estado: "no_cuadra", nota: `La factura ${numero} está anulada en ADM.` };
    const males = [];
    if (!clienteBien) males.push(f.cliente ? `La factura ${numero} está a nombre de ${f.cliente}.` : `ADM no dice a nombre de quién está la factura ${numero}.`);
    for (const l of lineas.filter((x) => !x.bien)) {
      males.push(l.adm > 0 ? `La factura ${numero} cobra ${l.codigo} ${veces(l.adm)} y ${ordenes.length > 1 ? `las ${ordenes.length} órdenes lo piden` : "la orden lo pide"} ${veces(l.orden)}.` : `La factura ${numero} no tiene el código ${l.codigo}.`);
    }
    if (males.length) return { ...r, estado: "no_cuadra", nota: males.join(" ") };
    const nombres = extras.map((x) => (x.repetido ? `${x.codigo} (${x.cantidad} de más)` : `${x.descripcion || x.codigo}${x.cantidad > 1 ? ` (${x.cantidad})` : ""}`));
    const nota = nombres.length ? `La factura ${numero} también trae: ${nombres.slice(0, 6).join(", ")}${nombres.length > 6 ? ` y ${nombres.length - 6} más` : ""}.` : "";
    return { ...r, estado: "cuadra", nota };
  };

  // Una factura a crédito y una al contado pueden tener el mismo número: si hay
  // varias, vale la del cliente de la orden. Si no se sabe cuál es, no cuadra.
  const vistas = facturas.map(una);
  if (vistas.length === 1) return vistas[0];
  const delCliente = vistas.filter((r) => r.clienteBien);
  if (delCliente.length === 1) return delCliente[0];
  return { ...(delCliente[0] || vistas[0]), estado: "no_cuadra", nota: `En ADM hay ${facturas.length} facturas con el número ${numero}.` };
}
