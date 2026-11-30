import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { appGusActiva } from "@/lib/app-gus-activa";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// V116 (maqueta V118, "236. sí"): prender y apagar el app Gus Dive.
// GET (público): { activa } -- lo leen las pantallas de los links para saber
// si enseñan "Instala el app" y "Volver al inicio".
// POST (solo el Titular): { activa: true|false } -> { ok, activa } o
// { falta: true } si todavía no se corrió migration_105.
export async function GET() {
  const activa = await appGusActiva(createServiceClient());
  return NextResponse.json({ activa }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const { data: p } = await supabase.from("profiles").select("es_titular").eq("id", user.id).maybeSingle();
  if (!p?.es_titular) return NextResponse.json({ error: "Solo el Titular puede prender o apagar el app." }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  if (typeof body.activa !== "boolean") return NextResponse.json({ error: "Falta si va prendida o apagada." }, { status: 400 });
  const s = createServiceClient();
  const { error } = await s.from("app_config").update({ app_gus_activa: body.activa }).eq("id", true);
  if (error) {
    if (/app_gus_activa/.test(error.message || "")) return NextResponse.json({ falta: true });
    return NextResponse.json({ error: "No se pudo guardar. Intenta de nuevo." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, activa: body.activa });
}
