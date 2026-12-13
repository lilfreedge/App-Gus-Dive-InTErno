import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { SALUD_OTRO, SALUD_DENTAL } from "@/lib/estudiantes/declaracion";
import { esOwd } from "@/lib/estudiantes/junto";
import { bajarArchivo, traerUrl, imagenPdf } from "@/lib/estudiantes/record-pdf";

// V123 (maqueta V147/V148, "13. me gusta… que a cada estudiante se le guarden sus
// 2 versiones"): el récord de entrenamiento de SNSI, su formulario tal cual
// (public/plantillas/record-snsi-owd.pdf, el que nos pasó Pipe), lleno solo con
// los datos, las fechas y las firmas que ya tiene el app. Por ahora solo Open
// Water Diver (es el único formulario que tenemos).
// Página 3 (maqueta V149, "14"): las 5 teorías y las 5 piscinas firmadas (solo la
// Piscina #6, opcional, queda vacía); Teoría Nitrox solo a quien lo tomó (a los
// demás, X); Aguas abiertas: Caleta 1 = #1 y Caleta 2 = #2; #3 y #4 con X.
// Ciudad, provincia, código postal, país y testigo: en blanco. El lugar de
// nacimiento, solo si la tienda lo confirmó (V123, migration_114).
export const tieneRecordSnsi = (cursoNombre) => esOwd(cursoNombre);

// Las posiciones se midieron sobre la página a 827 px de ancho (y desde arriba).
const K = 595.276 / 827;
const AZUL = rgb(0.05, 0.2, 0.55);

// Dónde está cada casilla del cuestionario médico (página 2): [x, y].
const C1 = 76, C2 = 331, C3 = 566, A2 = 430;
const CASILLAS = {
  "Gripe o congestión": [C1, 185],
  "Problemas respiratorios": [C1, 206],
  "Problemas del corazón": [C1, 226],
  "Infecciones en el oído": [C1, 247],
  Claustrofobia: [C1, 289],
  Fumas: [C1, 310],
  Cirugías: [C2, 185],
  "Alcohol en exceso": [C2, 206],
  Neumotórax: [C2, 226],
  "Accidentes graves": [C2, 247],
  "Problemas de oído": [C2, 268],
  "Migrañas frecuentes": [C2, 289],
  Alergias: [C2, 310],
  "Presión arterial": [C3, 185],
  Hernia: [C3, 206],
  "Úlceras en el estómago": [C3, 226],
  "Problemas en la espalda": [C3, 247],
  "Problemas de la vista": [C3, 268],
  "Discapacidad física": [C3, 289],
  "Epilepsia, convulsiones, vértigo, desmayos o pérdida de la vista": [C1, 358],
  Embarazo: [C1, 400],
  "Asma o enfisema": [C1, 421],
  "Pulmón o tuberculosis": [C1, 442],
  "Trauma craneal": [C1, 463],
  "Resfriados frecuentes o bronquitis": [A2, 422],
};

const dmy = (iso, corto = false) => {
  const [a, m, d] = String(iso || "").slice(0, 10).split("-");
  if (!a || !m || !d) return "";
  return `${d}/${m}/${corto ? a.slice(2) : a}`;
};
// La fecha en que aceptó la declaración, en hora de RD.
const fechaDe = (iso) => {
  if (!iso) return "";
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return dmy(iso);
  return dmy(new Date(t.getTime() - 4 * 3600000).toISOString());
};

export async function pdfRecordSnsi(s, d, origen = "") {
  const { est, b, f, instructor, nitrox } = d;
  const plantilla = origen ? await traerUrl(`${origen}/plantillas/record-snsi-owd.pdf`) : null;
  if (!plantilla) throw new Error("No se encontró el formulario de SNSI.");
  const pdf = await PDFDocument.load(plantilla);
  const fn = await pdf.embedFont(StandardFonts.Helvetica);
  const [p1, p2, p3] = pdf.getPages();
  const [firmaA, firmaI] = await Promise.all([bajarArchivo(s, est.firma), bajarArchivo(s, instructor.firma)]);
  const [imgA, imgI] = await Promise.all([imagenPdf(pdf, firmaA), imagenPdf(pdf, firmaI)]);
  const seguro = (t) => String(t ?? "").replace(/[^\x20-\x7E -ÿ]/g, "");
  const T = (pg, x, y, t, size = 8.5, ancho = 0) => {
    let s2 = seguro(t);
    if (!s2) return;
    if (ancho) while (s2 && fn.widthOfTextAtSize(s2, size) > ancho) s2 = s2.slice(0, -2) + ".";
    pg.drawText(s2, { x: x * K, y: 842 - y * K, size, font: fn, color: AZUL });
  };
  // Firma dentro de una caja de ancho x alto (en puntos); y = el borde de abajo, en px.
  const F = (pg, img, x, y, w = 58, h = 17) => {
    if (!img) return;
    const k = Math.min(w / img.width, h / img.height);
    pg.drawImage(img, { x: x * K, y: 842 - y * K, width: img.width * k, height: img.height * k });
  };
  const X = (pg, x, y, size = 10) => T(pg, x, y, "X", size);

  const dc = est.etapas?.declaracion || null;
  const menor = !!dc?.porTutor;
  const tutor = b.tutor?.nombre || "";
  const fechaDecl = fechaDe(dc?.en);
  const inicio = f?.inicio || est.fecha_inicio || "";
  const pasosEn = est.etapas?.pasosEn || {};
  const cel = String(b.celular || "").replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");

  // ---- Página 1: datos y declaración de consentimiento
  T(p1, 150, 114, b.nombre, 8.5, 210);
  // V123 (maqueta V150, "15. 3"): "Lugar y fecha de nacimiento". El lugar, solo
  // si la tienda lo confirmó en la ficha (migration_114); si no, solo la fecha.
  // Si no cabe, la letra se achica (hasta 6) antes de cortar.
  {
    const fnac = dmy(b.fecha_nacimiento);
    let lugar = seguro(b.lugar_nacimiento).trim();
    const junto = () => [lugar, fnac].filter(Boolean).join(", ");
    let tam = 8;
    while (tam > 6 && fn.widthOfTextAtSize(junto(), tam) > 100) tam -= 0.5;
    // Si aun así no cabe, se corta el lugar (la fecha se queda entera).
    while (lugar.length > 3 && fn.widthOfTextAtSize(junto(), tam) > 100) lugar = lugar.slice(0, -2).trim() + ".";
    T(p1, 628, 114, junto(), tam, 100);
  }
  T(p1, 140, 152, b.direccion, 8.5, 165);
  T(p1, 386, 191, cel);
  T(p1, 590, 191, b.correo, 8, 125);
  T(p1, 240, 229, instructor.nombre, 8.5, 240);
  T(p1, 700, 229, instructor.snsi);
  if (dc) {
    T(p1, 128, 996, fechaDecl);
    if (menor) {
      T(p1, 425, 1033, tutor, 8.5, 230);
      F(p1, imgA, 625, 1077);
    } else F(p1, imgA, 545, 1000);
  }
  if (inicio) {
    T(p1, 128, 1112, dmy(inicio));
    F(p1, imgI, 565, 1116);
  }

  // ---- Página 2: cuestionario médico y liberación de responsabilidad
  if (dc) {
    for (const x of dc.salud || []) {
      const pos = CASILLAS[x];
      if (pos) X(p2, pos[0], pos[1] + 4);
    }
    const otros = [(dc.salud || []).includes(SALUD_OTRO) ? dc.otro || "Otro" : "", (dc.salud || []).includes(SALUD_DENTAL) ? "Trabajo dental reciente" : ""].filter(Boolean);
    if (otros.length) {
      X(p2, C1, 488);
      T(p2, 392, 486, otros.join("; "), 8, 270);
    }
    if (dc.forma) X(p2, C1, 554);
    if (est.etapas?.certMedico) X(p2, C1, 577);
    T(p2, 165, 598, b.nombre, 8.5, 230);
    T(p2, 140, 627, fechaDecl);
    if (!menor) F(p2, imgA, 480, 630);
    else {
      T(p2, 200, 650, tutor, 8.5, 230);
      F(p2, imgA, 600, 655);
    }
    // Liberación
    T(p2, 64, 710, b.nombre, 8.5, 140);
    const [na, nm, nd] = String(b.fecha_nacimiento || "").slice(0, 10).split("-");
    if (na) T(p2, 356, 710, `${nd}   ${nm}   ${na}`, 8);
    T(p2, 200, 728, instructor.nombre, 8.5, 160);
    T(p2, 190, 756, "Gus Dive Center");
    T(p2, 530, 752, dmy(inicio));
    if (!menor) {
      T(p2, 42, 943, fechaDecl);
      T(p2, 320, 943, b.nombre, 8.5, 170);
      F(p2, imgA, 590, 948);
    } else {
      T(p2, 42, 1073, fechaDecl);
      T(p2, 300, 1073, b.nombre, 8.5, 170);
      T(p2, 42, 1111, tutor, 8.5, 170);
      F(p2, imgA, 300, 1114);
    }
  }

  // ---- Página 3: registro del entrenamiento
  const cols = [225, 328, 430, 532, 634, 737];
  const celda = (x, yF, yA, yI, fecha) => {
    if (!fecha) return;
    T(p3, x - 28, yF + 4, dmy(fecha, true), 8);
    F(p3, imgA, x - 34, yA + 11, 50, 16);
    F(p3, imgI, x - 34, yI + 11, 50, 16);
  };
  const conX = (x, ys) => ys.forEach((y) => X(p3, x - 4, y + 4, 11));
  const T1 = [143, 178, 213], PI = [285, 320, 355], AA = [655, 690, 725];
  // Teorías: #1-#3 con sus fechas; #4 y #5 con la fecha del examen (si no hay, la de la Teoría 3).
  const extra = pasosEn.examen || pasosEn.teoria3 || "";
  [pasosEn.teoria1, pasosEn.teoria2, pasosEn.teoria3, extra].forEach((fe, i) => celda(cols[i], ...T1, fe));
  celda(cols[5], ...T1, extra);
  // Teoría Nitrox (columna 5): solo a quien lo tomó.
  if (nitrox) {
    const fn2 = Object.values(nitrox.etapas?.pasosEn || {}).sort()[0] || "";
    celda(cols[4], ...T1, fn2);
  } else conX(cols[4], T1);
  // Piscinas #1-#5 con la fecha del día de piscina; la #6 (opcional) vacía.
  for (let i = 0; i < 5; i++) celda(cols[i], ...PI, pasosEn.piscina);
  if (pasosEn.piscina) {
    T(p3, 100, 420, dmy(pasosEn.piscina, true), 8);
    F(p3, imgA, 300, 424);
    F(p3, imgI, 660, 424);
  }
  // Aguas abiertas: Caleta 1 = #1, Caleta 2 = #2; #3 y #4 con X.
  celda(cols[0], ...AA, pasosEn.caleta1);
  celda(cols[1], ...AA, pasosEn.caleta2);
  conX(cols[2], AA);
  conX(cols[3], AA);
  const finCurso = [pasosEn.caleta1, pasosEn.caleta2].filter(Boolean).sort().pop();
  if (pasosEn.caleta1 && pasosEn.caleta2) {
    T(p3, 100, 812, dmy(finCurso, true), 8);
    F(p3, imgA, 300, 816);
    F(p3, imgI, 660, 816);
  }
  // Lo de Nitrox de abajo: X a quien no lo tomó.
  if (!nitrox) [[95, 580], [330, 580], [655, 580], [95, 974], [330, 974], [655, 974]].forEach(([x, y]) => X(p3, x, y, 10));
  // Documentos a adjuntar.
  if (dc) {
    X(p3, 49, 1031, 9);
    X(p3, 49, 1055, 9);
  }
  if (est.etapas?.certMedico) X(p3, 49, 1094, 9);

  return await pdf.save();
}
