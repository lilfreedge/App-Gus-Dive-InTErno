import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, tieneAcceso } from "@/lib/roles";
import { esServicioHidrostatica } from "@/lib/ordenes-estado";
import { tipoEquipoLabel } from "@/lib/tipo-equipo";

export const dynamic = "force-dynamic";

// V122 (maqueta V139, "2", "te marqué: probamos con todo"): lo que puede
// salir como aviso arriba de la pantalla en App Equipos de clientes. El
// navegador guarda qué ya vio y avisa solo lo nuevo (components/NovedadesClientes.js).
// Cada cosa lleva una clave que no se repite (`k`).
export async function GET() {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  if (!user || !tieneAcceso(profile, "equipos_clientes")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const C = "id, folio, no_orden_fisico, cliente_nombre_snapshot, tipo_equipo, tipo_equipo_otro, estado, que_se_hara, fecha_retorno_tienda, inspeccion_visual_realizada, holds, tecnico_asignado_id, created_at";
  const hace = (d) => new Date(Date.now() - d * 86400000).toISOString();
  const [entregar, nuevas, abiertas, notas] = await Promise.all([
    supabase.from("ordenes_equipos").select(C).eq("estado", "Pendiente por despachar"),
    supabase.from("ordenes_equipos").select(C).gte("created_at", hace(2)).neq("estado", "Entregado"),
    supabase.from("ordenes_equipos").select(C).neq("estado", "Entregado"),
    supabase.from("ordenes_notas_internas").select("id, orden_id, user_id, nombre, texto").gte("creado_en", hace(3)).neq("user_id", user.id),
  ]);
  const num = (o) => o.no_orden_fisico ?? o.folio ?? "";
  const linea = (o) => `No. ${num(o)} · ${o.cliente_nombre_snapshot || ""} — ${tipoEquipoLabel(o.tipo_equipo, o.tipo_equipo_otro)}`;
  const url = (o) => `/app-clientes/ordenes/${o.id}`;
  const items = [];
  // V131 (maqueta V169): "orden para entregar" ya sale como aviso de cambio de
  // estado (AvisosEstado, hasta "Leído"); aquí no, para no avisar dos veces.
  void entregar;
  for (const o of nuevas.data || []) items.push({ k: `nueva:${o.id}`, t: "Orden nueva registrada", x: linea(o), url: url(o) });
  for (const o of abiertas.data || []) {
    const holds = Array.isArray(o.holds) ? o.holds : [];
    const u = holds[holds.length - 1];
    if (u && !u.activo && u.fecha_resolucion && u.fecha_resolucion >= hace(3).slice(0, 10)) items.push({ k: `hold:${o.id}:${u.fecha_resolucion}`, t: "Respuesta de un Hold", x: linea(o), url: url(o) });
    if (o.tecnico_asignado_id === user.id) items.push({ k: `asig:${o.id}`, t: "Te asignaron una orden", x: linea(o), url: url(o) });
    if (["Pendiente por trabajar", "En proceso"].includes(o.estado) && esServicioHidrostatica(o.que_se_hara) && o.fecha_retorno_tienda && o.inspeccion_visual_realizada)
      items.push({ k: `lleno:${o.id}`, t: "Le hace falta llenado", x: linea(o), url: url(o) });
  }
  // Notas internas de otros que todavía no leí (sin migration_111, salen igual una vez).
  const ns = notas.data || [];
  if (ns.length) {
    const { data: ls, error: eL } = await supabase.from("ordenes_notas_leidas").select("nota_id").eq("user_id", user.id).in("nota_id", ns.map((n) => n.id));
    const leidas = new Set(eL ? [] : (ls || []).map((x) => x.nota_id));
    const porId = Object.fromEntries((abiertas.data || []).map((o) => [o.id, o]));
    for (const n of ns) {
      if (leidas.has(n.id)) continue;
      const o = porId[n.orden_id];
      items.push({ k: `nota:${n.id}`, t: `Nota interna nueva${n.nombre ? ` de ${n.nombre}` : ""}`, x: `${o ? `No. ${num(o)} · ` : ""}"${String(n.texto).slice(0, 80)}"`, url: `/app-clientes/ordenes/${n.orden_id}` });
    }
  }
  return NextResponse.json({ yo: user.id, items });
}
