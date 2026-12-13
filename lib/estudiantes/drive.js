import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { buzoPorId } from "@/lib/estudiantes/servidor";
import { declaracionCompleta, aceptoTexto, SALUD_OTRO } from "@/lib/estudiantes/declaracion";
import { datosRecord, pdfRecord, claveRecord } from "@/lib/estudiantes/record-pdf";
import { pdfRecordSnsi, tieneRecordSnsi } from "@/lib/estudiantes/record-snsi";

// V121 (maqueta V126, "4. ok. El drive es un gmail. Para cada estudiante
// tenemos una carpeta y el formato del nombre de la carpeta es el nombre del
// estudiante y su fecha de nacimiento"): copia sola de los documentos de cada
// estudiante en el Drive › Estudiantes › "NOMBRE (AAAA-MM-DD)".
//
// El app no entra al Drive: le manda los archivos a un Apps Script que la
// tienda pone en su Gmail (docs/apps-script-drive.js). Con dos variables en
// Vercel: DRIVE_SCRIPT_URL (el link del script) y DRIVE_SCRIPT_CLAVE (una
// clave que inventa la tienda; la misma va en el script). Sin ellas no hace
// nada. Se copia solo lo que cambió (est_drive guarda qué se copió).

const BUCKET = "estudiantes-docs";
const LOTE = 12 * 1024 * 1024; // lo que se manda al script de una vez
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", pdf: "application/pdf" };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const driveActivo = () => !!(process.env.DRIVE_SCRIPT_URL && process.env.DRIVE_SCRIPT_CLAVE);

// Como las carpetas que ya tienen: "ARIELA CORDERO (1990-06-30)" (en
// mayúsculas, sin tildes; la ñ se queda). El script encuentra también las
// viejas escritas un poco distinto (sin paréntesis, doble espacio, 1990-6-30).
export function nombreCarpeta(nombre, nac) {
  const n = String(nombre || "")
    .normalize("NFD")
    .replace(/([nN])̃/g, (_, c) => (c === "n" ? "ñ" : "Ñ"))
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(nac || "") ? `${n} (${nac})` : n;
}

const ext = (ruta) => (String(ruta || "").split(".").pop() || "jpg").toLowerCase();
const limpio = (t) => String(t || "").replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
const diaDe = (iso) => {
  const [a, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  return a ? `${d}-${MESES[m - 1]}-${a}` : "";
};

// Qué va en la carpeta: { nombre en el Drive, ruta en el almacenamiento | declaración }.
function archivosDe(b, ests) {
  const lista = [];
  const poner = (nombre, x) => {
    let n = nombre;
    for (let i = 2; lista.some((y) => y.nombre === n); i++) n = nombre.replace(/(\.[a-z0-9]+)$/, ` (${i})$1`);
    lista.push({ ...x, nombre: n });
  };
  if (b.foto) poner(`foto.${ext(b.foto)}`, { ruta: b.foto });
  if (b.docFoto) poner(`${b.doc || !b.pasaporte ? "cedula" : "pasaporte"}.${ext(b.docFoto)}`, { ruta: b.docFoto });
  if (b.certFoto) poner(`certificacion.${ext(b.certFoto)}`, { ruta: b.certFoto });
  for (const e of ests) {
    const curso = limpio(e.curso) || "curso";
    if (e.etapas?.declaracion) poner(`declaracion y salud ${curso}.pdf`, { decl: e.etapas.declaracion, est: e });
    if (e.firma) poner(`firma ${curso}.png`, { ruta: e.firma });
    for (const c of e.comprobantes || []) if (c?.ruta) poner(`${["comprobante", curso, diaDe(c.en)].filter(Boolean).join(" ")}.${ext(c.ruta)}`, { ruta: c.ruta });
  }
  return lista;
}
// Con qué se sabe si cambió: la ruta (cada subida tiene su propio nombre) o,
// para la declaración, cuándo la aceptó y la firma (el PDF lleva la firma).
const claveDe = (a) => (a.record ? `${a.snsi ? `snsi:${a.record.b?.lugar_nacimiento || ""}:` : ""}${claveRecord(a.record)}` : a.decl ? `decl:${a.decl.en}:${a.est.firma || ""}` : a.ruta);

async function bajar(s, ruta) {
  const { data, error } = await s.storage.from(BUCKET).download(ruta);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

// El PDF de la declaración y el cuestionario de salud (con la firma, si ya la tiene).
async function pdfDeclaracion(s, b, est, dc) {
  const pdf = await PDFDocument.create();
  const f = await pdf.embedFont(StandardFonts.Helvetica);
  const fb = await pdf.embedFont(StandardFonts.HelveticaBold);
  const seguro = (t) => String(t || "").replace(/[^\x20-\x7E -ÿ•·…“”‘’–—]/g, "");
  const ANCHO = 612;
  const ALTO = 792;
  const M = 54;
  let pag = pdf.addPage([ANCHO, ALTO]);
  let y = ALTO - M;
  const linea = (t, { size = 11, bold = false, color = rgb(0.1, 0.12, 0.15), gap = 4 } = {}) => {
    const font = bold ? fb : f;
    const palabras = seguro(t).split(/\s+/);
    let fila = "";
    const sacar = () => {
      if (y < M + size) {
        pag = pdf.addPage([ANCHO, ALTO]);
        y = ALTO - M;
      }
      pag.drawText(fila, { x: M, y: y - size, size, font, color });
      y -= size + gap;
      fila = "";
    };
    for (const p of palabras) {
      const prueba = fila ? `${fila} ${p}` : p;
      if (font.widthOfTextAtSize(prueba, size) > ANCHO - 2 * M && fila) {
        sacar();
        fila = p;
      } else fila = prueba;
    }
    if (fila) sacar();
  };
  const espacio = (n = 8) => (y -= n);

  linea("Gus Dive Center", { size: 10, color: rgb(0.4, 0.45, 0.5) });
  linea("Declaración y cuestionario de salud", { size: 18, bold: true, gap: 8 });
  linea(`Estudiante: ${b.nombre}`, { bold: true });
  if (b.nac) linea(`Fecha de nacimiento: ${b.nac}`);
  linea(`Curso: ${est.curso || ""}`);
  const cuando = new Date(dc.en);
  const fecha = isNaN(cuando) ? "" : cuando.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });
  linea(`Aceptada en el link de registro el ${fecha}${dc.porTutor ? `, por su padre, madre o tutor${b.tutor?.nombre ? ` (${b.tutor.nombre})` : ""}` : ""}`.replace(/\.?$/, "."));
  espacio(10);

  linea("Declaración", { size: 13, bold: true, gap: 6 });
  // V123: el texto de la versión que aceptó (la 1 o la 2).
  for (const [t, x] of declaracionCompleta(dc.v)) {
    linea(t, { bold: true, gap: 2 });
    linea(x, { size: 10.5 });
    espacio(4);
  }
  linea(dc.porTutor ? "Marcó: Leí y acepto la declaración en nombre del menor." : `Marcó: ${aceptoTexto(dc.v)}`, { size: 10.5 });
  espacio(10);

  linea("Cuestionario de salud", { size: 13, bold: true, gap: 6 });
  const marco = (dc.salud || []).map((x) => (x === SALUD_OTRO && dc.otro ? `Otro problema médico: ${dc.otro}` : x));
  if (marco.length) {
    linea("Marcó:", { bold: true, gap: 2 });
    for (const x of marco) linea(`•  ${x}`, { size: 10.5, gap: 2 });
  } else linea("No marcó nada de la lista.");
  espacio(4);
  linea(`Estoy en buena forma física para bucear: ${dc.forma ? "Sí" : "No lo marcó"}`);
  linea("Declaro que lo que marqué es verdad: Sí");
  if (marco.length || !dc.forma) linea("Se le pide certificado médico antes de entrar al agua.", { bold: true });

  // La firma del registro (si ya la tiene).
  if (est.firma) {
    const png = await bajar(s, est.firma);
    if (png) {
      try {
        const img = await pdf.embedPng(png);
        const w = 200;
        const h = (img.height / img.width) * w;
        if (y < M + h + 30) {
          pag = pdf.addPage([ANCHO, ALTO]);
          y = ALTO - M;
        }
        espacio(14);
        pag.drawImage(img, { x: M, y: y - h, width: w, height: h });
        y -= h + 4;
        linea("Firma", { size: 10, color: rgb(0.4, 0.45, 0.5) });
      } catch {
        // si la imagen no se puede leer, el PDF sale sin firma
      }
    }
  }
  return pdf.save();
}

async function mandarAlScript(carpeta, archivos) {
  const r = await fetch(process.env.DRIVE_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clave: process.env.DRIVE_SCRIPT_CLAVE, carpeta, archivos }),
    redirect: "follow",
    cache: "no-store",
  });
  const j = await r.json().catch(() => null);
  if (!j?.ok) throw new Error(j?.error === "clave" ? "La clave del Drive no coincide." : j?.error || "El Drive no contestó.");
  return j.url || "";
}

// Copia lo que falte de esta persona. Devuelve { ok, url } o { error } o { apagado }.
export async function copiarPersona(s, buzoId, origen = "") {
  if (!driveActivo()) return { apagado: true };
  const b = await buzoPorId(s, buzoId);
  if (!b) return { error: "No se encontró la persona." };
  const { data: ests } = await s.from("est_estudiantes").select("id, curso, firma, comprobantes, etapas, estado, creado_en").eq("buzo_id", b.id).neq("estado", "cancelado").order("creado_en");
  // Si todavía no se corrió el SQL (migration_108), copia todo cada vez.
  const { data: reg } = await s.from("est_drive").select("*").eq("buzo_id", b.id).maybeSingle();
  const hechos = reg?.archivos || {};
  const carpeta = nombreCarpeta(b.nombre, b.nac);
  const mismaCarpeta = !reg || reg.carpeta === carpeta;
  // V122 (maqueta V138): también el récord de entrenamiento de cada curso.
  const lista = archivosDe(b, ests || []);
  for (const e of ests || []) {
    if (!e.etapas?.declaracion && !Object.keys(e.etapas?.pasosEn || {}).length) continue;
    const d = await datosRecord(s, e.id);
    // V123 (maqueta V148, "13"): las 2 versiones, la de Gus y la de SNSI (solo Open Water).
    if (d) lista.push({ nombre: `record de entrenamiento Gus ${limpio(e.curso) || "curso"}.pdf`, record: d });
    if (d && tieneRecordSnsi(d.c.nombre || e.curso)) lista.push({ nombre: `record de entrenamiento SNSI ${limpio(e.curso) || "curso"}.pdf`, record: d, snsi: true });
  }
  const faltan = lista.filter((a) => !mismaCarpeta || hechos[a.nombre] !== claveDe(a));
  if (!faltan.length) return { ok: true, url: reg?.url || "", nada: true };

  const nuevos = mismaCarpeta ? { ...hechos } : {};
  let url = reg?.url || "";
  let error = "";
  let lote = [];
  let peso = 0;
  const mandar = async () => {
    url = (await mandarAlScript(carpeta, lote.map((x) => x.envio))) || url;
    for (const x of lote) nuevos[x.nombre] = x.clave;
    lote = [];
    peso = 0;
  };
  try {
    for (const a of faltan) {
      const bytes = a.record ? await (a.snsi ? pdfRecordSnsi(s, a.record, origen) : pdfRecord(s, a.record, origen)) : a.decl ? await pdfDeclaracion(s, b, a.est, a.decl) : await bajar(s, a.ruta);
      if (!bytes) continue;
      if (lote.length && peso + bytes.length > LOTE) await mandar();
      lote.push({ nombre: a.nombre, clave: claveDe(a), envio: { nombre: a.nombre, mime: a.decl || a.record ? "application/pdf" : MIME[ext(a.ruta)] || "application/octet-stream", datos: Buffer.from(bytes).toString("base64") } });
      peso += bytes.length;
    }
    if (lote.length) await mandar();
  } catch (e) {
    error = String(e?.message || e).slice(0, 200);
  }
  await s.from("est_drive").upsert({ buzo_id: b.id, carpeta, url: url || null, archivos: nuevos, en: new Date().toISOString(), error: error || null });
  return error ? { error, url } : { ok: true, url };
}
