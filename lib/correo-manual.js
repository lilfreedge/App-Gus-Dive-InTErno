import { Resend } from "resend";
import { marcoCorreo, escaparCorreo } from "./correo-formato";

// V119 (maqueta V123, "295. ok"): el correo con el manual del curso. Lo manda
// una persona desde la ficha del estudiante ("Enviar manual"); nunca sale solo.
// Mismo encabezado y botón rojo que el correo del link de curso. Sin "Ya
// completaste tu pago." (él: "quitar eso; el resto del mensaje se puede quedar").
const correoOk = (c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c || "").trim());

export function htmlManual({ origen, nombre, curso, link }) {
  const e = escaparCorreo;
  return marcoCorreo({
    origen,
    titulo: `Tu manual de ${curso}`,
    snsi: true,
    estilo: "gus",
    cuerpo: `<p style="margin:0 0 12px;">Hola ${e(nombre)},</p>
<p style="margin:0 0 14px;">Aquí tienes el manual del curso para que vayas estudiando antes de la primera clase.</p>
<p style="margin:0 0 16px;text-align:center;">
<a href="${e(link)}" style="display:inline-block;background:#cd3b28;color:#ffffff;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px;">Descargar el manual</a>
</p>
<p style="margin:0;">¡Nos vemos pronto!<br>Gus Dive Center</p>`,
  });
}

export async function mandarCorreoManual({ correo, nombre, curso, link, origen }) {
  if (!correoOk(correo) || !process.env.RESEND_API_KEY) return false;
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: process.env.REPORT_EMAIL_FROM || "Gus Dive <onboarding@resend.dev>",
      to: String(correo).trim(),
      ...(process.env.REPORT_EMAIL_REPLY_TO ? { replyTo: process.env.REPORT_EMAIL_REPLY_TO } : {}),
      subject: `Tu manual de ${curso}`,
      html: htmlManual({ origen, nombre, curso, link }),
      text: `Hola ${nombre},\n\nAquí tienes el manual del curso ${curso} para que vayas estudiando antes de la primera clase:\n${link}\n\n¡Nos vemos pronto!\nGus Dive Center`,
    });
    return !error;
  } catch {
    return false;
  }
}
