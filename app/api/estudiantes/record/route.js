import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getProfileYUser } from "@/lib/roles";
import { permisosEst } from "@/lib/estudiantes/modelo";
import { origenDe } from "@/lib/direccion";
import { datosRecord, pdfRecord } from "@/lib/estudiantes/record-pdf";
import { pdfRecordSnsi, tieneRecordSnsi } from "@/lib/estudiantes/record-snsi";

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
  const q = new URL(request.url).searchParams;
  const id = q.get("id") || "";
  // V123 (maqueta V148, "13"): ?v=snsi = el formulario de SNSI lleno solo.
  const snsi = q.get("v") === "snsi";
  const { data: ok } = await supabase.from("est_estudiantes").select("id").eq("id", id).maybeSingle();
  if (!ok) return new Response("No se encontró el estudiante.", { status: 404 });
  const s = createServiceClient();
  const d = await datosRecord(s, id);
  if (!d) return new Response("No se encontró el estudiante.", { status: 404 });
  if (snsi && !tieneRecordSnsi(d.c.nombre || d.est.curso)) return new Response("Este curso no tiene récord de SNSI todavía.", { status: 400 });
  let bytes;
  try {
    bytes = snsi ? await pdfRecordSnsi(s, d, origenDe(request)) : await pdfRecord(s, d, origenDe(request));
  } catch (e) {
    return new Response(String(e?.message || "No se pudo armar el récord."), { status: 500 });
  }
  const nombre = `Record de entrenamiento ${snsi ? "SNSI" : "Gus"} - ${String(d.b.nombre || "estudiante").replace(/[^\w\s.-]/g, "")}.pdf`;
  return new Response(bytes, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nombre}"`, "Cache-Control": "no-store" } });
}
