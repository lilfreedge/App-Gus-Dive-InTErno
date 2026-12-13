import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getProfileYUser, tieneAcceso } from "@/lib/roles";
import { avisarNotaNueva, avisarNotaLeida } from "@/lib/clientes-notas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// V122 (maqueta V139, "1. A"): las notas internas avisan en la campanita.
//  { nueva: notaId }   -> a los demás del app: "Fulano dejó una nota en la orden N"
//  { leidas: [ids] }   -> a quien escribió cada una: "Fulano leyó tu nota…"
//                         (V125, maqueta V162 "2. sí, quítalo": el app ya no lo llama;
//                         quién leyó solo lo ve el Titular y queda en la bitácora).
// Se revisa con la base que la nota es de quien la manda (nueva) o que de
// verdad la marcó como leída (leidas).
export async function POST(request) {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  if (!user || !tieneAcceso(profile, "equipos_clientes")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const s = createServiceClient();

  if (body.nueva) {
    const { data: nota } = await s.from("ordenes_notas_internas").select("*").eq("id", String(body.nueva)).maybeSingle();
    if (!nota || nota.user_id !== user.id) return NextResponse.json({ error: "No se encontró la nota." }, { status: 404 });
    const { data: orden } = await s.from("ordenes_equipos").select("id, folio, no_orden_fisico").eq("id", nota.orden_id).maybeSingle();
    if (orden) await avisarNotaNueva(s, { nota, orden });
    return NextResponse.json({ ok: true });
  }

  const ids = (Array.isArray(body.leidas) ? body.leidas : []).map(String).slice(0, 30);
  if (ids.length) {
    const { data: mias } = await s.from("ordenes_notas_leidas").select("nota_id").eq("user_id", user.id).in("nota_id", ids);
    const ok = new Set((mias || []).map((x) => x.nota_id));
    const { data: notas } = await s.from("ordenes_notas_internas").select("*").in("id", [...ok]);
    const idsOrden = [...new Set((notas || []).map((n) => n.orden_id))];
    const { data: ordenes } = idsOrden.length ? await s.from("ordenes_equipos").select("id, folio, no_orden_fisico").in("id", idsOrden) : { data: [] };
    const quien = String(profile?.full_name || user.email || "").split(" ")[0];
    for (const n of notas || []) {
      if (n.user_id === user.id) continue;
      const orden = (ordenes || []).find((o) => o.id === n.orden_id);
      if (orden) await avisarNotaLeida(s, { nota: n, orden, quien });
    }
  }
  return NextResponse.json({ ok: true });
}
