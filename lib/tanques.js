// V133 (maqueta V174, "5. así sí"): la descripción de un tanque de alquiler
// ya no se escribe a mano: se arma con Material, Tamaño y Gas (y una Nota
// opcional al final), en el mismo formato de siempre: "Aluminio 80cf · AIRE".
// Él: "63cf: no, esos pasan a 60cf".
//
// Columnas nuevas en tanques_alquiler (migration_121): material, tamano,
// gas, nota, fabricante, fecha_fabricacion. Si todavía no se corrió el SQL,
// el formulario saca los datos leyendo la descripción de hoy (leerDescripcion).

export const MATERIALES = ["Aluminio", "Acero"];
export const TAMANOS = ["60cf", "80cf", "100cf", "110cf", "120cf"];
export const GASES = ["Aire", "Nitrox"];
// "Otro" se escribe a mano.
export const FABRICANTES = ["Luxfer", "Catalina", "Faber", "Worthington"];

// "Aluminio 80cf · AIRE (amarillo)" -> { material, tamano, gas, nota }.
// Lo que no se encuentra queda "".
export function leerDescripcion(desc) {
  const t = String(desc || "");
  const mat = /\baluminio\b/i.test(t) ? "Aluminio" : /\bacero\b/i.test(t) ? "Acero" : "";
  const m = t.match(/(\d{2,3})\s*(?:cf|pies)/i);
  let tamano = "";
  if (m) {
    const n = Number(m[1]);
    tamano = `${n === 63 ? 60 : n}cf`;
  }
  const gas = /\bnitrox\b/i.test(t) ? "Nitrox" : /\baire\b/i.test(t) ? "Aire" : "";
  const p = t.match(/\(([^)]*)\)/);
  const nota = p ? p[1].trim() : "";
  return { material: mat, tamano, gas, nota };
}

// Los datos del tanque: las columnas nuevas si ya existen y tienen algo; si
// no, lo que se lee de la descripción.
export function datosDeTanque(tanque) {
  const t = tanque || {};
  const tieneColumnas = ["material", "tamano", "gas", "nota"].some((k) => t[k]);
  if (tieneColumnas) {
    return { material: t.material || "", tamano: t.tamano || "", gas: t.gas || "", nota: t.nota || "" };
  }
  return leerDescripcion(t.descripcion);
}

// { material, tamano, gas, nota } -> "Aluminio 80cf · AIRE (amarillo)".
// Con piezas que faltan, arma lo que hay; sin nada, "".
export function armarDescripcion({ material, tamano, gas, nota } = {}) {
  const izq = [material, tamano].filter(Boolean).join(" ");
  const partes = [izq, gas ? String(gas).toUpperCase() : ""].filter(Boolean).join(" · ");
  const n = String(nota || "").trim();
  return [partes, n ? `(${n})` : ""].filter(Boolean).join(" ");
}

// "2018-03-01" -> "03/2018".
export function mesAnioCorto(fecha) {
  const m = String(fecha || "").match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1]}` : "";
}

// "Luxfer · fabricado 03/2018" (o solo una de las dos partes, o "").
export function textoFabricacion(tanque) {
  const t = tanque || {};
  const fecha = mesAnioCorto(t.fecha_fabricacion);
  return [t.fabricante || "", fecha ? `fabricado ${fecha}` : ""].filter(Boolean).join(" · ");
}

// Error de Supabase porque falta alguna columna nueva (no se ha corrido el SQL).
export function faltaColumnaTanque(error) {
  if (!error) return false;
  const msg = `${error.message || ""} ${error.details || ""}`;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (/(material|tamano|gas|nota|fabricante|fecha_fabricacion)/i.test(msg) && /column|columna/i.test(msg))
  );
}
