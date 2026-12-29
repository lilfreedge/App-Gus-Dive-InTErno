import { buscarFacturas } from "@/lib/adm";
import { comparar, claveFacturaTexto, huellaOrden, motivoSalto } from "@/lib/bot-conciliacion";

// V151 (maqueta V191): Bot Gus revisa una factura (una o varias órdenes) contra ADM
// y deja el resultado en la base (función bot_resultado_orden, migration_129). Lo
// usan el botón de Conciliación y la revisión de cada noche. `s` es el cliente de
// servicio (solo servidor).
export const COLUMNAS_BOT =
  "id, folio, no_orden_fisico, estado, cliente_nombre_snapshot, factura, cotizacion, repuestos_usados_detalle, repuestos_usados, fecha_entrega_cliente, conciliada_en, conciliacion_bot";

export const faltaSQLBot = (e) => /bot_ajustes|bot_resultado_orden|conciliacion_bot|schema cache|Could not find|does not exist/i.test(String(e?.message || e || ""));
export const MENSAJE_SQL_BOT = "Falta correr en Supabase el SQL de la V151 (todo_v151_una_sola_vez.sql).";

export async function ajustesBot(s) {
  const { data, error } = await s.from("bot_ajustes").select("de_noche, conciliar, ultimo_error").eq("id", true).maybeSingle();
  return { ajustes: { de_noche: !!data?.de_noche, conciliar: !!data?.conciliar, ultimo_error: data?.ultimo_error || "" }, faltaSQL: !!error && faltaSQLBot(error), error };
}

// ADM bloquea al usuario después de 5 claves malas (y por ahora es el usuario de
// Pipe): si la clave falló, queda anotado y la revisión de noche no lo intenta más
// hasta que "Probar" (o una revisión) salga bien.
export const FALLO_CLAVE = /no aceptó los datos/i;
export async function anotarProblema(s, texto) {
  await s.from("bot_ajustes").update({ ultimo_error: texto || null }).eq("id", true);
}

// Las órdenes entregadas con ese mismo No. de factura (conciliadas o no).
async function hermanas(s, factura) {
  const f = String(factura).trim();
  const { data, error } = await s
    .from("ordenes_equipos")
    .select(COLUMNAS_BOT)
    .eq("estado", "Entregado")
    .ilike("factura", `%${f.replace(/[\\%_]/g, "\\$&")}%`)
    .limit(200);
  if (error) throw error;
  return (data || []).filter((o) => claveFacturaTexto(o.factura) === claveFacturaTexto(f));
}

// Devuelve { resultado, ordenes: [{ id, conciliacion_bot, conciliada_en, conciliada_por_nombre, conciliacion_notas }] }.
export async function revisarFactura(s, factura, { revision, conciliar }) {
  const todas = (await hermanas(s, factura)).filter((o) => !["cotizacion", "sin_factura"].includes(motivoSalto(o)));
  const pendientes = todas.filter((o) => !o.conciliada_en);
  // Si a una le faltan los códigos, esa factura la revisa una persona.
  if (!pendientes.length || todas.some((o) => motivoSalto(o))) return { resultado: null, ordenes: [] };

  const r = comparar(todas, await buscarFacturas(factura));
  const en = new Date().toISOString();
  const conciliarAhora = !!conciliar && r.estado === "cuadra" && !r.sinAnulada;
  const ordenes = [];
  for (const o of pendientes) {
    const guardar = {
      estado: r.estado,
      nota: r.nota,
      lineas: r.lineas,
      extras: r.extras.slice(0, 20),
      cliente_orden: r.clienteOrden,
      cliente_adm: r.clienteAdm,
      cliente_bien: r.clienteBien,
      sin_anulada: r.sinAnulada,
      huella: huellaOrden(o),
      revision,
      revisada_en: en,
    };
    const { data, error } = await s.rpc("bot_resultado_orden", { p_orden: o.id, p_factura: o.factura, p_resultado: guardar, p_nota: r.nota || null, p_conciliar: conciliarAhora });
    if (error) throw error;
    if (data) ordenes.push({ id: o.id, ...data });
  }
  return { resultado: r, ordenes };
}
