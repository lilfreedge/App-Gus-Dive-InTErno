// V139: Conciliación de App Equipos de clientes (maqueta V181, "1. pero pon que
// el número de orden, número de factura y los códigos a cobrar sea lo que más
// resalte... que no permita conciliar si el número que tiene es de cotización
// o demás"). La misma regla está en la base (public.factura_valida,
// migration_124.sql): si se cambia aquí, se cambia allá.

const limpio = (x) => String(x ?? "").trim();

// ¿Ese texto es un No. de factura? No lo es si está vacío, si es el mismo
// número de la cotización, si empieza con "COT", o si no tiene ningún número
// del 1 al 9 (N/A, pendiente, 0, -, etc.).
export function facturaValida(factura, cotizacion) {
  const f = limpio(factura);
  if (!f) return false;
  if (limpio(cotizacion) && f.toUpperCase() === limpio(cotizacion).toUpperCase()) return false;
  if (/^cot/i.test(f)) return false;
  return /[1-9]/.test(f);
}

// Por qué una orden entregada todavía no se puede conciliar (null si se puede).
export function motivoNoConciliable(o) {
  const f = limpio(o?.factura);
  const cot = limpio(o?.cotizacion);
  if (!f) return cot ? `Solo tiene la cotización ${cot}. Falta el No. de factura.` : "No tiene No. de factura.";
  if (cot && f.toUpperCase() === cot.toUpperCase()) return `${f} es el No. de la cotización, no el de la factura.`;
  if (/^cot/i.test(f)) return `${f} parece una cotización, no una factura.`;
  if (!/[1-9]/.test(f)) return `"${f}" no es un No. de factura.`;
  return null;
}

// V144 (nota del 22-dic con la orden 02198, "cuando sea un número de
// cotización, que diga cotización en vez de factura"; maqueta V183, pestaña 1,
// "sí"): el número que está en "factura" es en realidad la cotización.
export function esCotizacion(o) {
  const f = limpio(o?.factura);
  const cot = limpio(o?.cotizacion);
  if (!f) return false;
  return (!!cot && f.toUpperCase() === cot.toUpperCase()) || /^cot/i.test(f);
}

// V147 (maqueta V187, pestaña 5, "cot ok"): cómo se enseña un número que es
// la cotización: "Fact. 2111" → "Cot. 2111" (le quita "Fact.", "Factura" o
// "F." del principio). Si ya empieza con "cot", se queda igual.
export function textoCotizacion(f) {
  const t = limpio(f);
  if (!t) return "";
  if (/^cot/i.test(t)) return t;
  const sin = t.replace(/^(factura|fact|fac|f)\.?\s*(no\.?\s*)?/i, "").trim();
  return `Cot. ${sin || t}`;
}

// V147 (maqueta V187, pestaña 3: "que esas notificaciones salgan cuando una
// orden tiene más de 7 días cerrada"): cuántas órdenes entregadas hace más de 7
// días faltan por conciliar. Recibe el cliente de Supabase (del servidor). Sin el
// SQL de la V139, o si algo falla, 0 (no sale el aviso).
export const DIAS_AVISO_CONCILIAR = 7;
export function textoAvisoConciliar(n) {
  return `${n === 1 ? "1 orden entregada" : `${n} órdenes entregadas`} hace más de ${DIAS_AVISO_CONCILIAR} días ${n === 1 ? "falta" : "faltan"} por conciliar.`;
}
export async function contarPorConciliarViejas(supabase) {
  try {
    const hoy = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Santo_Domingo" }));
    hoy.setDate(hoy.getDate() - DIAS_AVISO_CONCILIAR);
    const limite = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
    const { count, error } = await supabase
      .from("ordenes_equipos")
      .select("id", { count: "exact", head: true })
      .eq("estado", "Entregado")
      .is("conciliada_en", null)
      .lt("fecha_entrega_cliente", limite);
    return error ? 0 : count || 0;
  } catch {
    return 0;
  }
}

// V148 ("5. sí"): lo mismo en App Interno, con las facturas de llenados cuyo
// último llenado tiene más de 7 días (función de la migration_128; sin ella, 0).
export function textoAvisoLlenados(n) {
  return `${n === 1 ? "1 factura de llenados" : `${n} facturas de llenados`} de hace más de ${DIAS_AVISO_CONCILIAR} días ${n === 1 ? "falta" : "faltan"} por conciliar.`;
}
export async function contarLlenadosPorConciliarViejos(supabase) {
  try {
    const { data, error } = await supabase.rpc("contar_facturas_llenados_por_conciliar", { p_dias: DIAS_AVISO_CONCILIAR });
    return error ? 0 : Number(data) || 0;
  } catch {
    return 0;
  }
}

// Número de la orden para ordenar (el físico; si no, el folio).
export function numeroDeOrden(o) {
  const n = Number(String(o?.no_orden_fisico ?? o?.folio ?? "").replace(/\D/g, ""));
  return Number.isFinite(n) ? n : 0;
}

// Los códigos a cobrar de la orden: [{ codigo, descripcion }].
export function codigosDeOrden(o) {
  const lista = Array.isArray(o?.repuestos_usados_detalle) && o.repuestos_usados_detalle.length
    ? o.repuestos_usados_detalle.map((r) => limpio(r?.nombre)).filter(Boolean)
    : limpio(o?.repuestos_usados).split(",").map(limpio).filter(Boolean);
  return lista.map((t) => {
    const i = t.indexOf(" · ");
    return i > 0 ? { codigo: t.slice(0, i), descripcion: t.slice(i + 3) } : { codigo: t, descripcion: "" };
  });
}

// ¿Falta el SQL de la V139? (la función o las columnas todavía no existen).
export function faltaSQLConciliacion(error) {
  const m = String(error?.message || error || "");
  return /conciliar_orden|conciliada_|factura_valida|does not exist|schema cache|Could not find/i.test(m);
}
