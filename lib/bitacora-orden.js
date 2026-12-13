import { esCambioVisible } from "./cambios";

// Ediciones de UNA orden que van en su Bitácora (feedback sobre v52,
// 6-oct-2026, pedido explícito: "la cantidad que aparece en () aparece en
// 0... corrige eso"). Compartido entre la pantalla de Bitácora de la
// orden y el contador de "Ver bitácora de la orden (N)" en la ficha, para
// que los dos cuenten exactamente lo mismo -- antes la ficha solo contaba
// las entradas de bitacora_orden (Holds resueltos, repuestos autorizados
// eliminados) y no las ediciones, que la pantalla sí muestra desde v49.
// Las ediciones sin ningún cambio real no cuentan (lib/cambios.js).
export async function edicionesDeLaOrden(supabase, ordenId, columnas = "*") {
  const { data } = await supabase
    .from("historial_con_nombre")
    .select(columnas)
    .eq("tabla", "ordenes_equipos")
    .eq("accion", "editar")
    .eq("registro_id", ordenId)
    .order("created_at", { ascending: false });
  return (data || []).filter(esCambioVisible);
}

// V125 (maqueta V162, pedido explícito: "el leído que solo me salga a mí y que
// eso figure dentro de la bitácora"): quién leyó cada nota interna de la orden
// (ordenes_notas_leidas, migration_111), sin contar al que la escribió. Si la
// tabla todavía no existe, no trae nada.
export async function lecturasDeNotas(supabase, ordenId) {
  const { data: notas, error } = await supabase.from("ordenes_notas_internas").select("id, user_id, nombre, texto").eq("orden_id", ordenId);
  if (error || !notas?.length) return [];
  const { data: ls, error: eL } = await supabase.from("ordenes_notas_leidas").select("nota_id, user_id, nombre, leida_en").in("nota_id", notas.map((n) => n.id));
  if (eL) return [];
  const porId = Object.fromEntries(notas.map((n) => [n.id, n]));
  return (ls || [])
    .filter((x) => porId[x.nota_id] && x.user_id !== porId[x.nota_id].user_id)
    .map((x) => ({ id: `${x.nota_id}-${x.user_id}`, quien: x.nombre || "Alguien", autor: porId[x.nota_id].nombre || "alguien", texto: porId[x.nota_id].texto || "", fecha: x.leida_en }));
}
