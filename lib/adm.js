import { mismoNumero } from "@/lib/bot-conciliacion";

// V151 (maqueta V191): leer facturas de ADM Cloud por su API oficial
// (docs.admcloud.net/es/Integrations y /WebApiGuide). Solo consulta: este archivo
// nada más hace GET. Solo en el servidor: los datos los pone Pipe en Vercel ›
// Settings › Environment Variables; nunca van en el código ni al navegador.
const BASE = "https://api.admcloud.net/api";
const DATOS = ["ADM_USUARIO", "ADM_CLAVE", "ADM_EMPRESA", "ADM_GRUPO", "ADM_INTEGRACION"];
const dato = (n) => String(process.env[n] || "").trim();

export const datosQueFaltan = () => DATOS.filter((n) => !dato(n));
export const admConfigurado = () => !datosQueFaltan().length;

// `fatal`: no sirve de nada seguir con las demás (la clave está mal, ADM no
// contesta…). Además, ADM bloquea al usuario si falla la clave varias veces.
export class ErrorAdm extends Error {
  constructor(mensaje, fatal = true) {
    super(mensaje);
    this.fatal = fatal;
  }
}

async function pedir(ruta, parametros = {}) {
  const faltan = datosQueFaltan();
  if (faltan.length) throw new ErrorAdm(`Falta en Vercel: ${faltan.join(", ")}.`);
  const u = new URL(`${BASE}/${ruta}`);
  u.searchParams.set("company", dato("ADM_EMPRESA"));
  u.searchParams.set("role", dato("ADM_GRUPO"));
  u.searchParams.set("appid", dato("ADM_INTEGRACION"));
  for (const [k, v] of Object.entries(parametros)) u.searchParams.set(k, String(v));
  let r;
  try {
    r = await fetch(u, {
      headers: { Authorization: `Basic ${Buffer.from(`${dato("ADM_USUARIO")}:${dato("ADM_CLAVE")}`, "utf8").toString("base64")}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ErrorAdm("ADM no contestó. Prueba otra vez en un rato.");
  }
  if (r.status === 401 || r.status === 403) {
    const e = new ErrorAdm("ADM no aceptó los datos del bot. Revisa en Vercel el usuario, la clave y el grupo antes de probar otra vez: ADM bloquea el usuario a los 5 intentos.");
    e.clave = true;
    throw e;
  }
  if (r.status === 404) return null;
  if (!r.ok) throw new ErrorAdm(`ADM contestó con un error (${r.status}).`);
  const j = await r.json().catch(() => null);
  if (j === null) throw new ErrorAdm("ADM contestó algo que no pude leer.");
  if (j && typeof j === "object" && !Array.isArray(j)) {
    const bien = campo(j, "success");
    if (bien === false) {
      const m = String(campo(j, "message") || "").slice(0, 200);
      if (/unauthori|permis|privileg|autoriz/i.test(m)) throw new ErrorAdm("Al grupo del bot le falta permiso para ver esa pantalla en ADM (Solo Consultar).");
      if (/not found|no (se )?(encontr|exist)/i.test(m)) return null;
      throw new ErrorAdm(m ? `ADM dijo: ${m}` : "ADM contestó con un error.");
    }
    if (campo(j, "data") !== undefined) return campo(j, "data");
  }
  return j;
}

// La documentación de ADM no enseña cómo se llaman los campos de la respuesta (solo
// los de crear), así que se buscan por sus nombres posibles, sin importar
// mayúsculas. "Probar conexión" avisa si alguno no apareció.
function campo(o, ...nombres) {
  if (!o || typeof o !== "object") return undefined;
  const llaves = Object.keys(o);
  for (const n of nombres) {
    const k = llaves.find((x) => x.toLowerCase() === n.toLowerCase());
    if (k !== undefined && o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  }
  return undefined;
}
const tiene = (o, ...nombres) => Object.keys(o || {}).some((k) => nombres.some((n) => n.toLowerCase() === k.toLowerCase()));
const texto = (x) => (x && typeof x === "object" ? texto(campo(x, "Name", "FullName", "CompanyName", "Description")) : String(x ?? "").trim());
const lista = (x) => {
  if (Array.isArray(x)) return x;
  const dentro = campo(x, "Items", "Data", "Results", "Rows");
  return Array.isArray(dentro) ? dentro : x && typeof x === "object" ? [x] : [];
};
const una = (x) => (Array.isArray(x) ? x[0] : x) || null;

const VOID = ["Void", "Voided", "IsVoid", "IsVoided", "Anulada", "Anulado", "IsCanceled", "Canceled", "Cancelled"];
const VOID_FECHA = ["VoidDate", "VoidedDate", "VoidedOn", "DateVoided"];
const ESTADO = ["Status", "DocStatus", "StatusName", "TransStatus", "State"];

// true / false / null (null: ADM no trae nada que diga si está anulada).
function anulada(f) {
  const v = campo(f, ...VOID);
  if (v !== undefined) return v === true || v === 1 || /^(true|1|si|sí|yes)$/i.test(String(v));
  if (campo(f, ...VOID_FECHA) !== undefined) return true;
  const e = campo(f, ...ESTADO);
  if (e !== undefined && Number.isNaN(Number(e))) return /void|anul|cancel/i.test(texto(e));
  if (tiene(f, ...VOID, ...VOID_FECHA)) return false;
  return null;
}

export function normalizarFactura(f) {
  const items = campo(f, "Items", "Lines", "Details", "TransItems");
  const filas = Array.isArray(items) ? items : [];
  const lineas = filas
    .map((l) => ({
      codigo: texto(campo(l, "ItemSKU", "SKU", "ItemCode", "Code")),
      nombre: texto(campo(l, "Name", "ItemName", "Description")),
      cantidad: Number(campo(l, "Quantity", "Qty")) || 0,
    }))
    .filter((l) => (l.codigo || l.nombre) && l.cantidad > 0);
  return {
    id: campo(f, "ID", "GUID", "TransID", "TransactionID", "DocGUID"),
    numero: texto(campo(f, "DocID", "DocNumber", "DocNo", "Number")),
    cliente: texto(campo(f, "RelationshipName", "CustomerName", "RelationshipFullName", "ClientName", "Relationship", "Customer")) || texto(campo(filas[0], "RelationshipName")),
    clienteId: campo(f, "RelationshipID", "CustomerID"),
    anulada: anulada(f),
    conLineas: Array.isArray(items),
    lineas,
  };
}

// Cómo se llaman los campos que mandó ADM (solo los nombres, nunca los datos), para
// ajustar normalizarFactura si algo no se pudo leer. Lo enseña "Probar".
function nombresDeCampos(f) {
  const lineas = campo(f, "Items", "Lines", "Details", "TransItems");
  const de = (o) => Object.keys(o || {}).slice(0, 120).join(", ");
  return `Factura: ${de(f)}${Array.isArray(lineas) && lineas[0] ? `\nArtículos: ${de(lineas[0])}` : ""}`;
}

async function completar(tipo, fila) {
  const corta = normalizarFactura(fila);
  let f = corta;
  let campos = nombresDeCampos(fila);
  if (corta.id) {
    const d = una(await pedir(`${tipo}/${encodeURIComponent(corta.id)}`));
    if (d) {
      f = normalizarFactura(d);
      campos = nombresDeCampos(d);
    }
  }
  if (!f.conLineas) {
    const e = new ErrorAdm("Entré a ADM y encontré la factura, pero no pude leer sus artículos.");
    e.campos = campos;
    throw e;
  }
  let cliente = f.cliente || corta.cliente;
  const clienteId = f.clienteId || corta.clienteId;
  if (!cliente && clienteId) {
    const c = una(await pedir(`Customers/${encodeURIComponent(clienteId)}`));
    cliente = texto(campo(c, "Name", "FullName", "CompanyName"));
  }
  return { ...f, campos, numero: f.numero || corta.numero, cliente, anulada: f.anulada === null ? corta.anulada : f.anulada };
}

// Las facturas de ADM con ese número (a crédito y al contado), completas. Vacío si no hay.
export async function buscarFacturas(numero) {
  const n = String(numero || "").trim();
  // Se busca como está escrito en la orden y, si no sale, solo con el número.
  const corto = (n.match(/(\d+)\D*$/)?.[1] || "").replace(/^0+(?=\d)/, "");
  const intentos = [{ DocID: n }, ...(corto && corto !== n ? [{ DocID: corto }] : []), { search: corto || n }];
  for (const p of intentos) {
    const salen = [];
    for (const tipo of ["CreditInvoices", "CashInvoices"]) {
      const vienen = lista(await pedir(tipo, { skip: 0, ...p }));
      if (vienen.length && !vienen.some((x) => normalizarFactura(x).numero)) {
        const e = new ErrorAdm("Entré a ADM, pero no reconocí el número de las facturas.");
        e.campos = nombresDeCampos(vienen[0]);
        throw e;
      }
      const filas = vienen.filter((x) => mismoNumero(normalizarFactura(x).numero, n));
      for (const x of filas) salen.push([tipo, x]);
    }
    if (salen.length > 5) throw new ErrorAdm(`En ADM salen demasiadas facturas con el número ${n}.`, false);
    if (salen.length) {
      const out = [];
      for (const [tipo, x] of salen) out.push(await completar(tipo, x));
      return out;
    }
  }
  return [];
}
