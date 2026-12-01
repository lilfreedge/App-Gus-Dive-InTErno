// V118 (pedido explícito: "corregí el nombre del cliente en editar clientes y aún
// sigue figurando mal escrito... ¿es posible que se actualice la modificación en
// la orden?" → "252. claro, al igual que el equipo o cualquier otra cosa";
// "253. debe de ser un cambio dependiendo a dónde yo haga el cambio").
// Cada orden guarda una copia del nombre del cliente y del tipo, marca y modelo
// del equipo (los *_snapshot), tomada al registrarla. Ahora:
// - Editar cliente: el nombre nuevo pasa a TODAS sus órdenes (también las
//   entregadas).
// - Editar equipo: el tipo, la marca y el modelo nuevos pasan a TODAS las
//   órdenes de ese equipo.
// - Editar datos de UNA orden sigue cambiando solo esa orden (como antes).
// El teléfono, la serie y lo demás del cliente o del equipo no se copian en la
// orden: se leen siempre de su ficha, así que ya salían al día.

export async function pasarNombreAOrdenes(supabase, clienteId, nombre) {
  if (!clienteId || !nombre) return { error: null };
  const { error } = await supabase.from("ordenes_equipos").update({ cliente_nombre_snapshot: nombre }).eq("cliente_id", clienteId);
  return { error };
}

export async function pasarEquipoAOrdenes(supabase, equipoId, { tipo_equipo, tipo_equipo_otro, marca, modelo }) {
  if (!equipoId || !tipo_equipo) return { error: null };
  const { error } = await supabase
    .from("ordenes_equipos")
    .update({
      tipo_equipo,
      tipo_equipo_otro: tipo_equipo_otro || null,
      equipo_marca_snapshot: marca || null,
      equipo_modelo_snapshot: modelo || null,
    })
    .eq("equipo_id", equipoId);
  return { error };
}
