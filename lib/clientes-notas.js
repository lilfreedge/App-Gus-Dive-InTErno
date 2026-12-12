import { tieneAcceso } from "@/lib/roles";

// V122 (maqueta V139, "1. A"): avisos de las notas internas de las órdenes
// (App Equipos de clientes) en la campanita. Solo servidor (llave de
// servicio). Si algo falla (p. ej. falta migration_111), no hace fallar nada.
export const numeroOrden = (o) => (o ? o.no_orden_fisico ?? o.folio ?? "" : "");

export async function avisarNotaNueva(s, { nota, orden }) {
  try {
    const { data: perfiles } = await s.from("profiles").select("*");
    const para = (perfiles || []).filter((p) => p.id !== nota.user_id && !p.eliminado_en && p.aprobado !== false && tieneAcceso(p, "equipos_clientes"));
    if (!para.length) return;
    const titulo = `${nota.nombre || "Alguien"} dejó una nota en la orden ${numeroOrden(orden)}`;
    const { error } = await s.from("notificaciones").insert(
      para.map((p) => ({ user_id: p.id, app: "clientes", titulo, texto: `"${String(nota.texto).slice(0, 150)}"`, url: `/app-clientes/ordenes/${orden.id}` }))
    );
    if (error) console.error("[avisarNotaNueva]", error.message);
  } catch (e) {
    console.error("[avisarNotaNueva]", e?.message || e);
  }
}

export async function avisarNotaLeida(s, { nota, orden, quien }) {
  try {
    if (!nota.user_id) return;
    const { error } = await s.from("notificaciones").insert({
      user_id: nota.user_id,
      app: "clientes",
      titulo: `${quien || "Alguien"} leyó tu nota en la orden ${numeroOrden(orden)}`,
      texto: `"${String(nota.texto).slice(0, 150)}"`,
      url: `/app-clientes/ordenes/${orden.id}`,
    });
    if (error) console.error("[avisarNotaLeida]", error.message);
  } catch (e) {
    console.error("[avisarNotaLeida]", e?.message || e);
  }
}
