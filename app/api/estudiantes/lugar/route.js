import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getProfileYUser } from "@/lib/roles";
import { permisosEst } from "@/lib/estudiantes/modelo";
import { preguntarIA } from "@/lib/ia";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// V123 (maqueta V150, "15. 3"): lee el lugar de nacimiento de la cédula (o el
// pasaporte) que subió la persona, con la IA de Claude. No guarda nada: le
// devuelve a la ficha lo que leyó y la tienda lo confirma o lo corrige (eso lo
// guarda la ficha). Solo el personal de Control Estudiantes. La ruta del
// archivo sale de la ficha de la persona, nunca del navegador.
const BUCKET = "estudiantes-docs";
const INSTRUCCIONES =
  "Esta es la foto o el escaneo de un documento de identidad (una cédula de la República Dominicana o un pasaporte). " +
  "Busca el LUGAR DE NACIMIENTO, tal como está escrito en el documento. " +
  "Responde SOLO el lugar, en una línea, con mayúsculas y minúsculas normales (por ejemplo: Santo Domingo, D.N.). " +
  "No escribas nada más: ni nombres, ni números, ni fechas. " +
  "Si en el documento no aparece el lugar de nacimiento o no se puede leer, responde solo: NO";

const json = (x, status = 200) => NextResponse.json(x, { status });

// Qué es el archivo, por sus primeros bytes (la IA lee JPG, PNG, WEBP y PDF; no HEIC).
function tipoDe(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  if (String.fromCharCode(...b.slice(0, 4)) === "%PDF") return "application/pdf";
  return "";
}

export async function POST(request) {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  const p = permisosEst(profile);
  if (!user || !(p.estudiantes || p.documentos)) return json({ ok: false, motivo: "permiso" }, 403);
  if (!process.env.ANTHROPIC_API_KEY) return json({ ok: false, motivo: "sin_llave" });

  let buzoId = "";
  try {
    ({ buzoId } = await request.json());
  } catch {
    // cuerpo inválido
  }
  // Que esa persona se pueda ver con su sesión.
  const { data: b } = await supabase.from("viajes_buzos").select("id, documento_foto").eq("id", String(buzoId || "")).maybeSingle();
  if (!b) return json({ ok: false, motivo: "persona" }, 404);
  const ruta = b.documento_foto || "";
  if (!ruta) return json({ ok: false, motivo: "sin_cedula" });

  const s = createServiceClient();
  const { data: archivo } = await s.storage.from(BUCKET).download(ruta);
  if (!archivo) return json({ ok: false, motivo: "archivo" });
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const tipo = tipoDe(bytes);
  const de = { en: new Date().toISOString(), de: ruta };
  if (!tipo) return json({ ok: true, lectura: { ...de, texto: "", motivo: "formato" } });
  // La IA acepta imágenes de hasta 5 MB (en base64 pesa un tercio más).
  if (bytes.length > (tipo === "application/pdf" ? 20 : 3.7) * 1024 * 1024) return json({ ok: true, lectura: { ...de, texto: "", motivo: "grande" } });

  const data = Buffer.from(bytes).toString("base64");
  const r = await preguntarIA(
    [tipo === "application/pdf" ? { type: "document", source: { type: "base64", media_type: tipo, data } } : { type: "image", source: { type: "base64", media_type: tipo, data } }, { type: "text", text: INSTRUCCIONES }],
    { maxTokens: 40, para: "lugar" }
  );
  if (!r.ok) return json({ ok: false, motivo: r.motivo });
  // Solo el lugar: una línea, sin comillas. Si trae números (p. ej. el No. de
  // cédula) no se usa.
  const texto = String(r.texto || "")
    .split("\n")[0]
    .replace(/^["'«“\s]+|["'»”\s]+$/g, "")
    .replace(/^lugar de nacimiento\s*:?\s*/i, "")
    .trim()
    .slice(0, 80);
  const bueno = texto && !/^no\b/i.test(texto) && !/\d{2,}/.test(texto);
  return json({ ok: true, lectura: { ...de, texto: bueno ? texto : "", ...(bueno ? {} : { motivo: "no_se_lee" }) } });
}
