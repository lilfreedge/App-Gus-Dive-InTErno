import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, esSoloVer } from "@/lib/roles";
import { permisosEst } from "@/lib/estudiantes/modelo";
import { primerNombre } from "@/lib/viajes/modelo";
import { origenDe } from "@/lib/direccion";
import { mandarCorreoManual } from "@/lib/correo-manual";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// El link del manual dura 7 días; si se vence, se vuelve a mandar desde la ficha.
const DURA = 7 * 24 * 3600;

// V119 (maqueta V123, "295. ok"): manda el manual del curso a un estudiante.
// Solo recibe el id del estudiante: el correo, el curso y el archivo salen de
// la base (con la sesión de quien lo manda, así que aplican sus permisos).
// Por correo si tiene; si no (o si el correo no sale), devuelve el link para
// que la pantalla lo mande por WhatsApp. Quién y cuándo lo anota la ficha.
export async function POST(request) {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  // V129: con "Solo ver" no se hace nada.
  if (esSoloVer(profile)) return NextResponse.json({ error: "Con \"Solo ver\" no se puede hacer esto." }, { status: 403 });
  const p = permisosEst(profile);
  if (!user || !(p.estudiantes || p.pagos)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const id = String(body.estudianteId || "");
  if (!id) return NextResponse.json({ error: "Falta el estudiante." }, { status: 400 });

  const { data: est } = await supabase.from("est_estudiantes").select("id, buzo_id, curso_id, curso").eq("id", id).maybeSingle();
  if (!est) return NextResponse.json({ error: "No se encontró el estudiante." }, { status: 404 });
  const { data: c } = await supabase.from("est_cursos").select("nombre, info").eq("id", est.curso_id).maybeSingle();
  const ruta = c?.info?.manual?.ruta;
  if (!ruta) return NextResponse.json({ error: "Este curso no tiene manual. Súbelo en Catálogo de cursos › Editar curso." }, { status: 400 });
  const { data: b } = await supabase.from("viajes_buzos").select("nombre, correo, celular").eq("id", est.buzo_id).maybeSingle();

  const { data: firmado, error: eUrl } = await supabase.storage.from("estudiantes-docs").createSignedUrl(ruta, DURA, { download: c?.info?.manual?.nombre || "manual.pdf" });
  if (eUrl || !firmado?.signedUrl) return NextResponse.json({ error: "No se pudo preparar el link del manual." }, { status: 500 });

  const curso = est.curso || c?.nombre || "tu curso";
  const nombre = primerNombre(b?.nombre || "") || "";
  const ok = await mandarCorreoManual({ correo: b?.correo, nombre, curso, link: firmado.signedUrl, origen: origenDe(request), leer: c?.info?.leer || "" });
  if (ok) return NextResponse.json({ ok: true, via: "correo" });
  return NextResponse.json({ ok: true, via: "whatsapp", url: firmado.signedUrl });
}
