import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getProfileYUser } from "@/lib/roles";
import { permisosEst } from "@/lib/estudiantes/modelo";
import { origenDe } from "@/lib/direccion";
import { datosRecord, pdfRecord } from "@/lib/estudiantes/record-pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// V122 (maqueta V138): el récord de entrenamiento en PDF, desde la ficha del
// estudiante (Ver récord). Solo el personal de Control Estudiantes; antes se
// revisa con su sesión que puede ver ese estudiante.
export async function GET(request) {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  const p = permisosEst(profile);
  if (!user || !(p.estudiantes || p.documentos || p.almacen || p.pagos)) return new Response("No autorizado", { status: 403 });
  const id = new URL(request.url).searchParams.get("id") || "";
  const { data: ok } = await supabase.from("est_estudiantes").select("id").eq("id", id).maybeSingle();
  if (!ok) return new Response("No se encontró el estudiante.", { status: 404 });
  const s = createServiceClient();
  const d = await datosRecord(s, id);
  if (!d) return new Response("No se encontró el estudiante.", { status: 404 });
  const bytes = await pdfRecord(s, d, origenDe(request));
  const nombre = `Record de entrenamiento - ${String(d.b.nombre || "estudiante").replace(/[^\w\s.-]/g, "")}.pdf`;
  return new Response(bytes, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nombre}"`, "Cache-Control": "no-store" } });
}
