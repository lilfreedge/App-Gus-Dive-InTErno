import { Resend } from "resend";
import { marcoCorreo, escaparCorreo } from "./correo-formato";

// V119 (maqueta V123, "295. ok"): el correo con el manual del curso. Lo manda
// una persona desde la ficha del estudiante ("Enviar manual"); nunca sale solo.
// Mismo encabezado y botón rojo que el correo del link de curso. Sin "Ya
// completaste tu pago." (él: "quitar eso; el resto del mensaje se puede quedar").
const correoOk = (c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c || "").trim());

// V123 (maqueta V148, "11. a"): si el curso dice qué leer, un recuadro rojo.
const leerTexto = (leer) => String(leer || "").trim();
export function htmlManual({ origen, nombre, curso, link, leer = "" }) {
  const e = escaparCorreo;
  const lt = leerTexto(leer);
  const recuadro = lt
    ? `<div style="border:2px solid #c0392b;background:#fdecea;color:#7a1d12;border-radius:10px;padding:10px 12px;margin:0 0 16px;">
<b style="display:block;margin-bottom:2px;">Importante: antes de la primera clase debes leer ${e(lt)} del manual.</b>
La clase parte de ese contenido.
</div>`
    : "";
  return marcoCorreo({
    origen,
    titulo: `Tu manual de ${curso}`,
    snsi: true,
    estilo: "gus",
    cuerpo: `<p style="margin:0 0 12px;">Hola ${e(nombre)},</p>
<p style="margin:0 0 14px;">Aquí tienes el manual del curso para que vayas estudiando antes de la primera clase.</p>
${recuadro}<p style="margin:0 0 16px;text-align:center;">
<a href="${e(link)}" style="display:inline-block;background:#cd3b28;color:#ffffff;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px;">Descargar el manual</a>
</p>
<p style="margin:0;">¡Nos vemos pronto!<br>Gus Dive Center</p>`,
  });
}

export async function mandarCorreoManual({ correo, nombre, curso, link, origen, leer = "" }) {
  if (!correoOk(correo) || !process.env.RESEND_API_KEY) return false;
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: process.env.REPORT_EMAIL_FROM || "Gus Dive <onboarding@resend.dev>",
      to: String(correo).trim(),
      ...(process.env.REPORT_EMAIL_REPLY_TO ? { replyTo: process.env.REPORT_EMAIL_REPLY_TO } : {}),
      subject: `Tu manual de ${curso}`,
      html: htmlManual({ origen, nombre, curso, link, leer }),
      text: `Hola ${nombre},\n\nAquí tienes el manual del curso ${curso} para que vayas estudiando antes de la primera clase:\n${link}\n${leerTexto(leer) ? `\nIMPORTANTE: antes de la primera clase debes leer ${leerTexto(leer)} del manual. La clase parte de ese contenido.\n` : ""}\n¡Nos vemos pronto!\nGus Dive Center`,
    });
    return !error;
  } catch {
    return false;
  }
}
