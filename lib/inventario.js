// V134: Inventario ADMcloud. Leer el Excel que exporta ADM Cloud
// (Reportes › Inventario › Existencia por ubicación) y las cuentas del conteo.
// Columnas de ese reporte (16-dic-2026): Línea de Negocio, Marca, Código (SKU),
// Descripción, Ubicación, Existencia, Unidad, Costo Promedio, Total.

export const PASOS_ADM = [
  "Entra a ADM Cloud.",
  "Ve a Reportes › Inventario › Existencia por ubicación.",
  "En Ubicación pon Tienda.",
  "Exporta a Excel.",
  "Súbelo aquí.",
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
  // V135: si algún día el Excel trae categoría, se usa para contar por partes.
  { k: "categoria", prueba: (h) => /categor|familia|departamento|grupo/.test(h), nombre: "Categoría" },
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
      categoria: mapa.categoria !== undefined ? String(r[mapa.categoria] ?? "").trim() || null : null,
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
  // V137 ("no tiene por qué aparecer dinero"): en pantalla se cuentan
  // artículos y unidades, no pesos.
  let unidadesFalta = 0;
  let unidadesSobra = 0;
  for (const it of items) {
    const s = estadoItem(it);
    if (s.e === "sin") continue;
    contados++;
    if (s.e === "falta") {
      faltan++;
      valorFalta += s.valor || 0;
      unidadesFalta += -s.dif;
    } else if (s.e === "sobra") {
      sobran++;
      valorSobra += s.valor || 0;
      unidadesSobra += s.dif;
    } else iguales++;
  }
  return {
    total: items.length,
    contados,
    sinContar: items.length - contados,
    faltan,
    sobran,
    iguales,
    unidadesFalta,
    unidadesSobra,
    valorFalta,
    valorSobra,
    neto: valorFalta + valorSobra,
  };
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
  "Contó",
  "Nota",
];

// V138 ("que el app pregunte antes de guardar una cantidad rara"): pregunta si
// lo que se escribió es el código del artículo, o si es más de 10 veces lo de
// ADM y por más de 20. Devuelve null si la cantidad es normal.
export function cantidadRara(it, txt, valor) {
  const t = String(txt ?? "").trim().toUpperCase();
  const esCodigo = t !== "" && t === String(it?.codigo ?? "").trim().toUpperCase();
  const adm = Math.max(Number(it?.existencia) || 0, 0);
  const grande = valor > 10 * adm && valor - adm > 20;
  return esCodigo || grande ? { esCodigo } : null;
}

// V138: el Excel original que se subió al abrir el inventario se guarda tal
// cual en el almacenamiento privado "inventario" (migration_123).
export const BUCKET_INVENTARIO = "inventario";
export function rutaOriginal(conteoId, nombreArchivo) {
  const ext = (String(nombreArchivo || "").match(/\.(xlsx|xls|csv)$/i)?.[1] || "xlsx").toLowerCase();
  return `${conteoId}/original.${ext}`;
}

export function nombreConteoDeHoy(fecha = new Date()) {
  const mes = fecha.toLocaleDateString("es-DO", { month: "long" });
  return `Inventario de ${mes} ${fecha.getFullYear()}`;
}

// Error de Supabase porque todavía no se corrió el SQL de la V134.
export function faltaSQLInventario(error) {
  if (!error) return false;
  const msg = `${error.message || ""} ${error.details || ""}`;
  return error.code === "42P01" || error.code === "PGRST205" || /inv_conteos|inv_items|does not exist|could not find the table/i.test(msg);
}

// V135 ("quiero todo"): contar por partes. Si el Excel trae categoría (con
// más de un valor), los grupos son las categorías; si no, la primera palabra
// de la descripción ("BOTAS", "CAMISETA"…), juntando singular y plural.
function primeraPalabra(desc) {
  const p = normalizar(desc).split(/[\s,/-]+/).filter(Boolean)[0] || "";
  return p.replace(/[^a-z0-9ñ]/g, "");
}
function claveGrupo(p) {
  if (p.length > 4 && p.endsWith("es") && !p.endsWith("ies")) return p.slice(0, -2);
  if (p.length > 3 && p.endsWith("s")) return p.slice(0, -1);
  return p;
}
export function usaCategorias(articulos) {
  const set = new Set(articulos.map((a) => a.categoria).filter(Boolean));
  return set.size > 1;
}
export function grupoDe(articulo, conCategorias) {
  if (conCategorias) return articulo.categoria || "Sin categoría";
  const p = primeraPalabra(articulo.descripcion || articulo.codigo);
  return p ? claveGrupo(p) : "otros";
}
// [{ clave, nombre, cantidad }] de mayor a menor. El nombre es la forma en
// que más se escribe en el Excel (BOTAS antes que BOTA si hay más BOTAS).
export function gruposDe(articulos) {
  const conCat = usaCategorias(articulos);
  const mapa = new Map();
  for (const a of articulos) {
    const clave = grupoDe(a, conCat);
    const g = mapa.get(clave) || { clave, cantidad: 0, formas: new Map() };
    g.cantidad++;
    const forma = conCat ? clave : String(a.descripcion || a.codigo).trim().split(/[\s,]+/)[0].toUpperCase();
    g.formas.set(forma, (g.formas.get(forma) || 0) + 1);
    mapa.set(clave, g);
  }
  return [...mapa.values()]
    .map((g) => ({ clave: g.clave, cantidad: g.cantidad, nombre: [...g.formas.entries()].sort((x, y) => y[1] - x[1])[0][0] }))
    .sort((x, y) => y.cantidad - x.cantidad || x.nombre.localeCompare(y.nombre, "es"));
}

// El código que leyó la cámara, contra los códigos del conteo (sin importar
// mayúsculas ni espacios).
export function buscarPorCodigo(items, leido) {
  const t = normalizar(leido).replace(/\s+/g, "");
  if (!t) return null;
  return items.find((it) => normalizar(it.codigo).replace(/\s+/g, "") === t) || null;
}
