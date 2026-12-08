// V121 (maqueta V126, "3. ok"): la declaración del curso y el cuestionario de
// salud del link de registro. Lo mismo que trae el récord de entrenamiento de
// SNSI, con texto propio (él: "el documento no debe de figurar tal cual").
// Él quitó de la lista: embarazo, enfermedad de descompresión, falta de aire
// con frío o ejercicio, discapacidad física, consumo de drogas, úlceras y
// alcohol en exceso; "Estoy en buena forma física" va aparte.
export const DECLARACION_VERSION = 1;

export const DECLARACION_RESUMEN = [
  "El buceo tiene riesgos. Tu instructor te enseña a manejarlos.",
  "Sigues siempre sus instrucciones y las normas de seguridad.",
  "Nos dices la verdad sobre tu salud.",
  "Si no sigues las instrucciones, la responsabilidad es tuya.",
];

export const DECLARACION_COMPLETA = [
  ["Riesgos del buceo", "El buceo es emocionante, pero tiene riesgos, como cualquier actividad en el agua: lesiones por presión, enfermedad de descompresión y, en casos graves, la muerte. El curso existe para que aprendas a prevenirlos y a manejarlos, siempre con tu instructor."],
  ["Tu salud", "Para bucear hay que estar en buena salud. Debes decirnos la verdad sobre tus condiciones médicas y tus medicamentos. Si tienes alguna, te pediremos un certificado médico antes de entrar al agua."],
  ["Normas y seguridad", "Te comprometes a seguir las instrucciones de tu instructor, a no separarte del grupo y a avisar si no te sientes bien."],
  ["Responsabilidad", "Entiendes que Gus Dive Center, SNSI y sus instructores no responden por lo que pase si no sigues las instrucciones o si no dijiste la verdad sobre tu salud."],
  ["Menores de edad", "Si el estudiante es menor de edad, su padre, madre o tutor acepta en su nombre."],
];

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
];
// "Importante para respirar aire comprimido" (en el récord: "problemas asociados
// para respirar oxígeno en alta presión").
export const SALUD_AIRE = [
  "Epilepsia, convulsiones, vértigo, desmayos o pérdida de la vista",
  "Asma o enfisema",
  "Pulmón o tuberculosis",
  "Trauma craneal",
  "Resfriados frecuentes o bronquitis",
];
export const SALUD_OTRO = "Otro problema médico";
export const SALUD_TODOS = [...SALUD_LISTA, ...SALUD_AIRE, SALUD_OTRO];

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
export const pideCertificado = (dc) => !!dc && (dc.salud.length > 0 || !dc.forma);
