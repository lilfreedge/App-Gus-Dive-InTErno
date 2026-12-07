import { Resend } from "resend";
import { marcoCorreo, origenDeLink } from "./correo-formato";
import { fechaLarga } from "./viajes/modelo";

// V77 (pedido explícito, con foto: "cambia el mensaje y pon que le va a
// llegar por correo cuando haya un curso. Y al momento que le llegue ese
// correo que le llegue el URL directo para inscribirse en el curso") --
// mismo patrón que lib/correo-lista-espera.js: si no hay correo o no está
// configurado Resend, no pasa nada (no detiene el botón). Devuelve true si
// se mandó. El link de inscripción (con la fecha más próxima del curso, si
// hay una abierta) se arma del lado del cliente, igual que el botón de
// WhatsApp de al lado (ver Interesados.js, enviarCorreoCurso).
const escapar = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const correoOk = (c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c || "").trim());

// V119 (maqueta V122): título "¡Llegó el momento de bucear!", el encabezado de
// los links (estilo "gus": azul mar, GUS al centro, SNSI en la esquina
// amarilla), "curso X" sin el "de", la fecha en que empieza en un cuadro azul
// clarito y solo el botón rojo "Inscribirme" (colores: opción 4). El link largo
// queda solo en la versión de texto del correo.
const TITULO = "¡Llegó el momento de bucear!";
const fechaDelCurso = (inicio) => {
  const iso = String(inicio || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  return `${fechaLarga(iso)} de ${iso.slice(0, 4)}`;
};

export function htmlInteresadoCurso({ nombre, curso, link, inicio }) {
  const l = escapar(link); // el link lleva "&" (la fecha y la marca del interesado)
  const fecha = fechaDelCurso(inicio);
  return marcoCorreo({
    origen: origenDeLink(link),
    titulo: TITULO,
    snsi: true,
    estilo: "gus",
    cuerpo: `<p style="margin:0 0 12px;">Hola ${escapar(nombre)},</p>
<p style="margin:0 0 12px;">Ya tenemos un curso <b>${escapar(curso)}</b> disponible.</p>
${fecha ? `<div style="background:#e6f6fd;border:1px solid #a9def5;border-radius:10px;padding:10px 12px;margin:0 0 14px;color:#06324f;"><div style="font-size:12px;font-weight:bold;color:#1b7fae;">Empieza el</div><div style="font-weight:bold;color:#06324f;">${escapar(fecha)}</div></div>` : ""}
<p style="margin:0 0 12px;">Toca el botón para inscribirte:</p>
<p style="margin:0 0 16px;text-align:center;">
<a href="${l}" style="display:inline-block;background:#cd3b28;color:#ffffff;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px;">Inscribirme</a>
</p>
<p style="margin:0;">¡Nos vemos pronto!<br>Gus Dive Center</p>`,
  });
}

const mensaje = ({ correo, nombre, curso, link, inicio }) => {
  const fecha = fechaDelCurso(inicio);
  return {
    from: process.env.REPORT_EMAIL_FROM || "Gus Dive <onboarding@resend.dev>",
    to: String(correo).trim(),
    ...(process.env.REPORT_EMAIL_REPLY_TO ? { replyTo: process.env.REPORT_EMAIL_REPLY_TO } : {}),
    subject: `${TITULO} - ${curso}`,
    html: htmlInteresadoCurso({ nombre, curso, link, inicio }),
    text: `Hola ${nombre},\n\nYa tenemos un curso ${curso} disponible.${fecha ? ` Empieza el ${fecha}.` : ""}\n\nEntra a este link para inscribirte:\n${link}\n\n¡Nos vemos pronto!\nGus Dive Center`,
  };
};

export async function mandarCorreoInteresadoCurso({ correo, nombre, curso, link, inicio }) {
  if (!correoOk(correo) || !process.env.RESEND_API_KEY) return false;
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send(mensaje({ correo, nombre, curso, link, inicio }));
    return !error;
  } catch {
    return false;
  }
}

// V79 (maqueta V79, "1. B"): a varios de una vez, cada uno con su propio
// link. Va en un solo pedido a Resend (hasta 100 correos), para no chocar con
// su límite de pedidos por segundo. Devuelve true si Resend los aceptó.
export async function mandarCorreosInteresadoCurso(lista) {
  const buenos = (lista || []).filter((x) => correoOk(x.correo)).slice(0, 100);
  if (!buenos.length || !process.env.RESEND_API_KEY) return false;
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.batch.send(buenos.map(mensaje));
    return !error;
  } catch {
    return false;
  }
}
