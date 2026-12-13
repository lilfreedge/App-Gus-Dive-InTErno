// V121 (maqueta V126, "3. ok"): la declaración del curso y el cuestionario de
// salud del link de registro. Lo mismo que trae el récord de entrenamiento de
// SNSI, con texto propio (él: "el documento no debe de figurar tal cual").
// Él quitó de la lista: embarazo, enfermedad de descompresión, falta de aire
// con frío o ejercicio, discapacidad física, consumo de drogas, úlceras y
// alcohol en exceso; "Estoy en buena forma física" va aparte.
// V123 (maqueta V150, "8": la opción C con sus textos): versión 2. "Lo
// importante" y la declaración completa van en el mismo orden (salud, normas,
// datos, riesgos, responsabilidad, menores), y abajo el
// botón "Ver la declaración de SNSI" enseña el texto de su formulario tal cual
// (imágenes de su PDF en public/plantillas). Maqueta V151 ("ok si quita el
// punto 4"): sin "Gus Dive Center es miembro de SNSI" (sigue en el texto de
// SNSI del botón); quedan 6 puntos. Quien aceptó la versión 1 la
// conserva en su copia del Drive (declaracionCompleta).
export const DECLARACION_VERSION = 2;

export const DECLARACION_RESUMEN = [
  "Nos dices la verdad sobre tu salud, tus medicamentos, tus trabajos dentales recientes, y no buceas bajo los efectos del alcohol ni de drogas.",
  "Sigues las instrucciones de tu instructor, no sales de su vista y avisas si no te sientes bien.",
  "Usamos tus datos solo para el curso y tu certificación.",
  "El buceo tiene riesgos, incluso graves. Tu instructor te enseña a prevenirlos y manejarlos.",
  "Entiendes que el buceo tiene riesgos y aceptas que son tu responsabilidad.",
  "Si eres menor de edad, acepta y responde por ti tu padre, madre o tutor.",
];

export const DECLARACION_COMPLETA = [
  ["Tu salud", "Para bucear hay que estar en buena salud y razonablemente en forma: no hace falta ser atleta, pero bucear exige esfuerzo físico. Debes decirnos la verdad sobre tus condiciones médicas y tus medicamentos; si tienes alguna, te pediremos un certificado médico antes de entrar al agua. Si tomas medicamentos, consulta a tu médico antes del curso. No se puede bucear bajo los efectos del alcohol o de drogas. Si te hicieron un trabajo dental hace poco (empaste, extracción, endodoncia o cirugía) o tienes una caries, avísanos y consulta con tu dentista antes de bucear."],
  ["Normas y seguridad", "Te comprometes a seguir las instrucciones de tu instructor, a no salir de su vista ni separarte del grupo y a avisar si no te sientes bien."],
  ["Tus datos", "Usamos tus datos y documentos solo para el curso y para tu certificación con SNSI."],
  ["Riesgos del buceo", "El buceo es emocionante, pero tiene riesgos, como cualquier actividad en el agua: lesiones por presión, enfermedad de descompresión, embolia y, en casos graves, la muerte. Algunas inmersiones se hacen lejos de una cámara hiperbárica. El curso existe para que aprendas a prevenirlos y a manejarlos, siempre con tu instructor."],
  // Maquetas V151 a V155 (él: la A, sin "aunque todo se haga bien", con el "final 3").
  ["Responsabilidad", "El buceo tiene riesgos y aceptas que son tu responsabilidad. Tu instructor te cuida y te enseña a bucear con seguridad, pero aun así aceptas que Gus Dive Center, SNSI y sus instructores no son responsables de lo que pase durante el curso si no sigues las instrucciones o no dijiste la verdad sobre tu salud."],
  ["Menores de edad", "Si el estudiante es menor de edad, su padre, madre o tutor acepta en su nombre y asume toda la responsabilidad."],
];

// El texto de SNSI tal cual, en imágenes (recortes de su formulario).
export const DECLARACION_SNSI = ["/plantillas/snsi-declaracion.png", "/plantillas/snsi-liberacion.png"];

export const ACEPTO_TEXTO = "Leí y acepto la declaración de riesgos, responsabilidad y renuncia.";

// La versión 1 (V121 a V122), para la copia del Drive de quien la aceptó así.
const DECLARACION_V1 = [
  ["Riesgos del buceo", "El buceo es emocionante, pero tiene riesgos, como cualquier actividad en el agua: lesiones por presión, enfermedad de descompresión y, en casos graves, la muerte. El curso existe para que aprendas a prevenirlos y a manejarlos, siempre con tu instructor."],
  ["Tu salud", "Para bucear hay que estar en buena salud. Debes decirnos la verdad sobre tus condiciones médicas y tus medicamentos. Si tienes alguna, te pediremos un certificado médico antes de entrar al agua."],
  ["Normas y seguridad", "Te comprometes a seguir las instrucciones de tu instructor, a no separarte del grupo y a avisar si no te sientes bien."],
  ["Responsabilidad", "Entiendes que Gus Dive Center, SNSI y sus instructores no responden por lo que pase si no sigues las instrucciones o si no dijiste la verdad sobre tu salud."],
  ["Menores de edad", "Si el estudiante es menor de edad, su padre, madre o tutor acepta en su nombre."],
];
const esV1 = (v) => v == null || Number(v) === 1;
export const declaracionCompleta = (v) => (esV1(v) ? DECLARACION_V1 : DECLARACION_COMPLETA);
export const aceptoTexto = (v) => (esV1(v) ? "Leí y acepto la declaración de riesgos y responsabilidad." : ACEPTO_TEXTO);

export const SALUD_LISTA = [
  "Gripe o congestión",
  "Problemas respiratorios",
  "Problemas del corazón",
  "Infecciones en el oído",
  "Claustrofobia",
  "Fumas",
  "Cirugías",
  "Neumotórax",
  "Accidentes graves",
  "Problemas de oído",
  "Migrañas frecuentes",
  "Alergias",
  "Presión arterial",
  "Hernia",
  "Problemas en la espalda",
  "Problemas de la vista",
  // V123 (maqueta V148, "16. agrega: Alcohol en exceso, Úlceras en el estómago,
  // Discapacidad física, Embarazo"): como en el cuestionario de SNSI.
  "Alcohol en exceso",
  "Úlceras en el estómago",
  "Discapacidad física",
];
// "Importante para respirar aire comprimido" (en el récord: "problemas asociados
// para respirar oxígeno en alta presión").
export const SALUD_AIRE = [
  "Epilepsia, convulsiones, vértigo, desmayos o pérdida de la vista",
  "Asma o enfisema",
  "Pulmón o tuberculosis",
  "Trauma craneal",
  "Resfriados frecuentes o bronquitis",
  "Embarazo",
];
// V123 (maqueta V146/V148, "12. debemos de pedirle que consulte con su dentista y
// de todas formas le pediremos certificado médico en caso de ser necesario"): lo
// dental va aparte: pide que consulte con su dentista, no el certificado médico.
export const SALUD_DENTAL = "Trabajo dental reciente (empaste, extracción, endodoncia o cirugía)";
export const SALUD_OTRO = "Otro problema médico";
export const SALUD_TODOS = [...SALUD_LISTA, ...SALUD_AIRE, SALUD_DENTAL, SALUD_OTRO];

// Lo que se guarda (del navegador al servidor): solo lo que está en la lista.
export function limpiarDeclaracion(x) {
  if (!x || x.acepta !== true || x.verdad !== true) return null;
  const salud = Array.isArray(x.salud) ? [...new Set(x.salud.filter((s) => SALUD_TODOS.includes(s)))] : [];
  return {
    v: DECLARACION_VERSION,
    acepta: true,
    verdad: true,
    forma: x.forma === true,
    salud,
    otro: salud.includes(SALUD_OTRO) ? String(x.otro || "").trim().slice(0, 200) : "",
    porTutor: x.porTutor === true,
    en: new Date().toISOString(),
  };
}
// Si marcó algo (o no marcó "Estoy en buena forma física"), se le pide certificado médico.
// Lo dental no cuenta para el certificado (sale "que consulte con su dentista").
export const pideCertificado = (dc) => !!dc && (dc.salud.some((x) => x !== SALUD_DENTAL) || !dc.forma);
export const pideDentista = (dc) => !!dc && (dc.salud || []).includes(SALUD_DENTAL);
