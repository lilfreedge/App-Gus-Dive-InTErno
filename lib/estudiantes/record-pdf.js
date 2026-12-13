import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { PASOS } from "@/lib/estudiantes/modelo";
import { SALUD_OTRO } from "@/lib/estudiantes/declaracion";
import { esNitrox } from "@/lib/estudiantes/junto";

// V122 (maquetas V136–V138; "creo que me gusta más esa opción", "1. B"): el
// récord de entrenamiento que arma el app, para imprimir o bajar en PDF (y
// copia en el Drive). Con el logo de Gus y el de SNSI, el No. de miembro SNSI
// del instructor al lado de su nombre, la declaración y la salud del link, y
// cada clase con su fecha, la firma del alumno (la del registro) y la del
// instructor (la de su ficha), que salen solas cuando se marca la clase.
// Solo servidor. `s`: cliente con llave de servicio.
const BUCKET = "estudiantes-docs";
const CENTRO = "2602"; // sale del récord de papel de SNSI (al lado de "Gus Dive Center")
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const CLASES = ["teoria1", "teoria2", "teoria3", "examen", "piscina"];
const AGUA = ["caleta1", "caleta2", "caletaNocturna"];
const corto = (k) => (k === "examen" ? "Examen" : k === "nitrox" ? "Teoría Nitrox" : PASOS.find((p) => p.k === k)?.corto || k);
const dia = (iso) => {
  const [a, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  return a ? `${d} ${MESES[m - 1]} ${a}` : "";
};
const sumar = (iso, n) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

async function bajar(s, ruta) {
  if (!ruta) return null;
  const { data } = await s.storage.from(BUCKET).download(ruta);
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}
async function traer(url) {
  try {
    const r = await fetch(url, { cache: "no-store" });
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
async function imagen(pdf, bytes) {
  if (!bytes) return null;
  try {
    return bytes[0] === 0x89 ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  } catch {
    return null;
  }
}
// V123: también los usa el récord de SNSI (record-snsi.js).
export const bajarArchivo = bajar;
export const traerUrl = traer;
export const imagenPdf = imagen;

// Lo que hace falta para el récord de un estudiante (filas de la base).
export async function datosRecord(s, estudianteId) {
  const { data: est } = await s.from("est_estudiantes").select("*").eq("id", estudianteId).maybeSingle();
  if (!est) return null;
  const [{ data: b }, { data: c }, { data: f }] = await Promise.all([
    s.from("viajes_buzos").select("*").eq("id", est.buzo_id).maybeSingle(),
    est.curso_id ? s.from("est_cursos").select("*").eq("id", est.curso_id).maybeSingle() : Promise.resolve({ data: null }),
    est.fecha_id ? s.from("est_fechas").select("*").eq("id", est.fecha_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const nombreInstr = est.instructor || f?.instructor || "";
  const { data: ins } = nombreInstr ? await s.from("est_instructores").select("*").eq("nombre", nombreInstr).maybeSingle() : { data: null };
  // V123: si con el Open Water agregó Nitrox (para el récord de SNSI).
  const { data: otros } = await s.from("est_estudiantes").select("id, curso, estado, fecha_id, etapas").eq("buzo_id", est.buzo_id).neq("id", est.id);
  const nitrox = (otros || []).find((x) => x.estado !== "cancelado" && !x.fecha_id && esNitrox(x.curso)) || null;
  return { est, b: b || {}, c: c || {}, f: f || null, instructor: { nombre: nombreInstr, snsi: ins?.snsi || "", firma: ins?.firma || "" }, nitrox };
}

// Clave que cambia cuando cambia algo del récord (para la copia del Drive).
export const claveRecord = (d) =>
  `record:${JSON.stringify(d.est.etapas?.pasosEn || {})}:${d.est.firma || ""}:${d.instructor.firma}:${d.instructor.snsi}:${d.est.etapas?.declaracion?.en || ""}:${d.est.etapas?.certMedico?.en || ""}:${d.nitrox ? JSON.stringify(d.nitrox.etapas?.pasosEn || {}) : ""}`;

export async function pdfRecord(s, d, origen = "") {
  const { est, b, c, f, instructor } = d;
  const pdf = await PDFDocument.create();
  const pag = pdf.addPage([595.28, 841.89]);
  const fn = await pdf.embedFont(StandardFonts.Helvetica);
  const fb = await pdf.embedFont(StandardFonts.HelveticaBold);
  const seguro = (t) => String(t ?? "").replace(/[^\x20-\x7E -ÿ•·…“”‘’–—]/g, "");
  const tinta = rgb(0.1, 0.12, 0.15);
  const gris = rgb(0.42, 0.47, 0.53);
  const M = 42;
  const W = 595.28 - 2 * M;
  let y = 841.89 - M;
  const texto = (t, x, yy, { size = 10, bold = false, color = tinta, ancho = 0, centro = false } = {}) => {
    const font = bold ? fb : fn;
    let s2 = seguro(t);
    if (ancho) while (s2 && font.widthOfTextAtSize(s2, size) > ancho) s2 = s2.slice(0, -2) + "…";
    const w = font.widthOfTextAtSize(s2, size);
    pag.drawText(s2, { x: centro ? x - w / 2 : x, y: yy, size, font, color });
  };
  const linea = (x1, yy, x2, grosor = 0.6, color = rgb(0.6, 0.6, 0.6)) => pag.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: grosor, color });
  const caja = (x, yy, w, h) => pag.drawRectangle({ x, y: yy, width: w, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.6 });
  const poner = (img, x, yy, w, h) => {
    if (!img) return;
    const k = Math.min(w / img.width, h / img.height);
    pag.drawImage(img, { x: x + (w - img.width * k) / 2, y: yy + (h - img.height * k) / 2, width: img.width * k, height: img.height * k });
  };

  // V123 (maqueta V148, "13. ok"): arriba, la misma franja de los links: azul,
  // GUS en el centro y la esquina amarilla de SNSI.
  const [lg, ls, firmaA, firmaI] = await Promise.all([
    origen ? traer(`${origen}/logo-gus-icon.png`) : null,
    origen ? traer(`${origen}/logo-snsi.png`) : null,
    bajar(s, est.firma),
    bajar(s, instructor.firma),
  ]);
  const [imgG, imgS, imgA, imgI] = await Promise.all([imagen(pdf, lg), imagen(pdf, ls), imagen(pdf, firmaA), imagen(pdf, firmaI)]);
  const ALTO = 64;
  const TOPE = 841.89;
  pag.drawRectangle({ x: 0, y: TOPE - ALTO, width: 595.28, height: ALTO, color: rgb(78 / 255, 186 / 255, 232 / 255) });
  poner(imgG, (595.28 - 140) / 2, TOPE - ALTO + (ALTO - 26) / 2, 140, 26);
  const anchoS = 96;
  const altoS = 32;
  const r = 14;
  pag.drawSvgPath(`M 0 0 L ${anchoS} 0 L ${anchoS} ${altoS} L ${r} ${altoS} Q 0 ${altoS} 0 ${altoS - r} Z`, { x: 595.28 - anchoS, y: TOPE, color: rgb(246 / 255, 206 / 255, 70 / 255) });
  poner(imgS, 595.28 - anchoS + 14, TOPE - altoS + 8, anchoS - 26, altoS - 15);
  y = TOPE - ALTO - 26;
  texto("RÉCORD DE ENTRENAMIENTO", M + W / 2, y, { size: 16, bold: true, centro: true });
  y -= 15;
  texto(`Curso ${c.nombre || est.curso || ""} · Gus Dive Center · Centro SNSI ${CENTRO}`, M + W / 2, y, { size: 9.5, color: gris, centro: true });
  y -= 26;

  // Datos
  const inicio = f?.inicio || est.fecha_inicio || "";
  const campo = (val, et, x, yy, w) => {
    texto(val || " ", x, yy, { size: 10.5, ancho: w });
    linea(x, yy - 4, x + w);
    texto(et, x, yy - 13, { size: 7.5, color: gris });
  };
  const mitad = (W - 20) / 2;
  campo(b.nombre, "Nombre y apellido del alumno", M, y, mitad);
  campo(dia(b.fecha_nacimiento), "Fecha de nacimiento", M + mitad + 20, y, mitad);
  y -= 32;
  campo(b.celular ? String(b.celular).replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3") : "", "Celular del alumno", M, y, mitad);
  campo(inicio ? `${dia(inicio)} al ${dia(sumar(inicio, 6))}` : "", "Fecha de curso", M + mitad + 20, y, mitad);
  y -= 32;
  campo([instructor.nombre, instructor.snsi ? `Miembro SNSI No. ${instructor.snsi}` : ""].filter(Boolean).join(" · "), "Instructor SNSI", M, y, W);
  y -= 34;

  // Declaración y salud
  const titulo = (t) => {
    texto(t.toUpperCase(), M, y, { size: 9, bold: true });
    linea(M, y - 4, M + W, 1.2, tinta);
    y -= 18;
  };
  titulo("Declaración y salud");
  const dc = est.etapas?.declaracion;
  if (dc) {
    const cuando = new Date(dc.en).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
    texto(`Aceptó la declaración de riesgos${dc.v >= 2 ? ", responsabilidad y renuncia" : " y responsabilidad"} en el link de registro el ${cuando}${dc.porTutor ? ", por su padre, madre o tutor" : ""}.`.replace(/\.\.$/, "."), M, y, { size: 9.5, ancho: W });
    y -= 13;
    const marco = (dc.salud || []).map((x) => (x === SALUD_OTRO && dc.otro ? `Otro: ${dc.otro}` : x));
    const cert = est.etapas?.certMedico ? ` Certificado médico: recibido el ${dia(String(est.etapas.certMedico.en).slice(0, 10))}.` : marco.length || !dc.forma ? " Certificado médico: pendiente." : "";
    texto(`Cuestionario de salud: ${marco.length ? `marcó ${marco.join(", ")}` : "no marcó nada"}. Buena forma física: ${dc.forma ? "sí" : "no lo marcó"}.${cert}`, M, y, { size: 9.5, ancho: W });
    y -= 10;
  } else {
    texto("Se registró antes de la declaración del link.", M, y, { size: 9.5, color: gris });
    y -= 10;
  }
  poner(imgA, M, y - 34, 160, 32);
  y -= 38;
  linea(M, y, M + 200);
  texto("Firma del alumno (en el registro)", M, y - 9, { size: 7.5, color: gris });
  y -= 26;

  // Tablas de clases
  const pasosCurso = Array.isArray(c.pasos) ? c.pasos : [];
  const toca = (k) => (k === "examen" ? c.lleva_examen !== false : pasosCurso.includes(k));
  // V123 (maqueta V150, "14. antes del examen"): la Teoría Nitrox, solo a quien
  // tomó Nitrox con el Open Water, entre la Teoría 3 y el Examen. Si ya marcaron
  // su teoría (en la ficha del Nitrox) sale con la fecha y las firmas; si no, en
  // blanco para firmarla a mano. No cuenta para "Curso completado".
  const fechaNx = d.nitrox ? Object.values(d.nitrox.etapas?.pasosEn || {}).filter(Boolean).sort()[0] || "" : "";
  const fechas = { ...(est.etapas?.pasosEn || {}), ...(fechaNx ? { nitrox: fechaNx } : {}) };
  const clases = CLASES.filter(toca);
  if (d.nitrox) {
    const i = clases.indexOf("examen");
    clases.splice(i < 0 ? clases.length : i, 0, "nitrox");
  }
  const tabla = (nombre, ks) => {
    if (!ks.length) return;
    titulo(nombre);
    const primera = 92;
    const ancho = (W - primera) / ks.length;
    const filas = ["Fecha", "Firma alumno", "Firma instructor"];
    const alto = [16, 30, 30];
    let yy = y;
    caja(M, yy - 16, W, 16);
    ks.forEach((k, i) => texto(corto(k), M + primera + ancho * i + ancho / 2, yy - 11, { size: 8.5, bold: true, centro: true }));
    yy -= 16;
    filas.forEach((fl, r) => {
      caja(M, yy - alto[r], primera, alto[r]);
      texto(fl, M + 5, yy - alto[r] / 2 - 3, { size: 8.5, bold: true });
      ks.forEach((k, i) => {
        const x = M + primera + ancho * i;
        caja(x, yy - alto[r], ancho, alto[r]);
        const f2 = fechas[k];
        if (!f2) return;
        if (r === 0) texto(dia(f2).replace(/ \d{4}$/, ""), x + ancho / 2, yy - 11, { size: 8.5, centro: true });
        if (r === 1) poner(imgA, x + 3, yy - alto[r] + 3, ancho - 6, alto[r] - 6);
        if (r === 2) poner(imgI, x + 3, yy - alto[r] + 3, ancho - 6, alto[r] - 6);
      });
      yy -= alto[r];
    });
    y = yy - 20;
  };
  tabla("Clases", clases);
  tabla("Aguas abiertas", AGUA.filter(toca));

  // Curso completado
  titulo("Curso completado");
  const todas = [...CLASES, ...AGUA].filter(toca);
  const completo = todas.length > 0 && todas.every((k) => fechas[k]);
  const fin = completo ? todas.map((k) => fechas[k]).sort().pop() : "";
  campo(fin ? dia(fin) : "", "Fecha", M, y, mitad);
  if (completo) poner(imgA, M + mitad + 20, y - 4, 150, 26);
  linea(M + mitad + 20, y - 4, M + W);
  texto("Firma del alumno", M + mitad + 20, y - 13, { size: 7.5, color: gris });
  y -= 40;
  if (completo) poner(imgI, M, y - 4, 150, 26);
  linea(M, y - 4, M + mitad);
  texto("Firma del instructor", M, y - 13, { size: 7.5, color: gris });
  texto("Foto · Cédula · Certificado médico: en su ficha del app", M + mitad + 20, y, { size: 9, ancho: mitad });
  linea(M + mitad + 20, y - 4, M + W);
  texto("Documentos", M + mitad + 20, y - 13, { size: 7.5, color: gris });

  texto(`Hecho con el app de Gus Dive Center · ${dia(new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10))}`, M + W / 2, 28, { size: 7.5, color: gris, centro: true });
  return pdf.save();
}
