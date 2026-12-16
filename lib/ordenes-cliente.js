// V122 (maqueta V143: "1. b", "2. 3", "3. ok"; pedido: "lo que necesita saber
// es cuáles órdenes tiene el cliente en la tienda para uno poder trabajarlas
// simultáneamente y poder entregarle al cliente todo junto").
import { estadoParaVer, salioATaller, ESTADO_POR_VERIFICAR, CAMPOS_FALTAN } from "./ordenes-estado";
import { tipoEquipoLabel } from "./tipo-equipo";

// Lo que hace falta de cada orden abierta del cliente.
export const CAMPOS_DEL_CLIENTE = `${CAMPOS_FALTAN}, tipo_equipo_otro`;

export function numeroOrden(o) {
  return String(o?.no_orden_fisico ?? o?.folio ?? "");
}
const numOrden = (o) => Number(numeroOrden(o).replace(/\D/g, "")) || 0;

// Las órdenes abiertas del mismo cliente (incluida esta), por número.
export function abiertasDelCliente(orden, abiertas) {
  if (!orden?.cliente_id) return [];
  return (abiertas || [])
    .filter((x) => x.cliente_id === orden.cliente_id && x.estado !== "Entregado")
    .sort((a, b) => numOrden(a) - numOrden(b));
}

// { [cliente_id]: ["2217", "2218", ...] } solo para clientes con 2 o más.
export function numerosPorCliente(abiertas) {
  const por = {};
  for (const x of abiertas || []) {
    if (!x.cliente_id || x.estado === "Entregado") continue;
    (por[x.cliente_id] ||= []).push(x);
  }
  const out = {};
  for (const [id, l] of Object.entries(por)) {
    if (l.length >= 2) out[id] = l.sort((a, b) => numOrden(a) - numOrden(b)).map(numeroOrden);
  }
  return out;
}

const ddmm = (f) => {
  const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : "";
};

// Dónde está cada una, corto. punto: g = lista, m = fuera de la tienda, s = lo demás.
export function estadoCortoOrden(o, ajustes) {
  const est = estadoParaVer(o, ajustes);
  if (est === "Pendiente por despachar") return { texto: "lista para entregar", punto: "g", lista: true, corto: "lista para entregar" };
  if (est === ESTADO_POR_VERIFICAR) return { texto: "por verificar para despachar", punto: "s" };
  if (est === "En Hold") return { texto: "en Hold", punto: "s", corto: "en Hold" };
  if (!o.fecha_retorno_tienda && o.fecha_envio_hidrostatica) {
    return { texto: `en PH desde el ${ddmm(o.fecha_envio_hidrostatica)}`, punto: "m", corto: "en prueba hidrostática" };
  }
  if (!o.fecha_retorno_tienda && salioATaller(o)) {
    return { texto: `en reparación desde el ${ddmm(o.fecha_envio)}`, punto: "m", corto: "en reparación" };
  }
  if (est === "En proceso") return { texto: "en proceso", punto: "s" };
  return { texto: "por trabajar", punto: "s" };
}

// App del técnico: "2218 (tanque, en prueba hidrostática) y 2219 (BC)".
export function textoOtrasDelCliente(otras, ajustes) {
  const partes = (otras || []).map((x) => {
    const eq = tipoEquipoLabel(x.tipo_equipo, x.tipo_equipo_otro) || "";
    const eqTxt = eq === eq.toUpperCase() ? eq : eq.charAt(0).toLowerCase() + eq.slice(1);
    const donde = estadoCortoOrden(x, ajustes).corto;
    const dentro = [eqTxt, donde].filter(Boolean).join(", ");
    return dentro ? `${numeroOrden(x)} (${dentro})` : numeroOrden(x);
  });
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

// V125 (maquetas V162–V164, "1. B", color "1"): "Por cliente" del Inicio.
// V130 (tienda, V165): "Pendiente por trabajar" y "Listo" en vez de "Por trabajar" y "Para entregar". Cada
// orden del Inicio una sola vez, con dónde está (si sale en dos secciones,
// manda la primera de esta lista), agrupadas por cliente: primero los de más
// órdenes abiertas y, entre iguales, el que lleva más días.
export function ordenesPorCliente({ enHold, enHidrostatica, enReparacion, porVerificar, listasParaEntregar, porTrabajar }) {
  const diasDesde = (f) => (f ? Math.max(0, Math.floor((Date.now() - new Date(String(f).slice(0, 10) + "T12:00:00").getTime()) / 86400000)) : 0);
  const textoDias = (n) => `${n} ${n === 1 ? "día" : "días"}`;
  const vistas = new Set();
  const enLista = [];
  const meter = (lista, f) => {
    for (const o of lista || []) {
      if (vistas.has(o.id)) continue;
      vistas.add(o.id);
      enLista.push({ o, ...f(o) });
    }
  };
  meter(enHold, (o) => ({ estado: "En Hold", clase: "h", detalle: o.hold_fecha_inicio ? `en Hold ${textoDias(diasDesde(o.hold_fecha_inicio))}` : "" }));
  meter(enHidrostatica, (o) => ({ estado: "En PH", clase: "ph", detalle: o.fecha_envio_hidrostatica ? `enviado ${ddmm(o.fecha_envio_hidrostatica)}` : "" }));
  meter(enReparacion, (o) => ({ estado: "En reparación", clase: "rep", detalle: o.fecha_envio ? `enviado ${ddmm(o.fecha_envio)}` : "" }));
  meter(porVerificar, (o) => ({ estado: "Por verificar", clase: "ver", lista: true, detalle: o.fecha_listo_entrega ? `lista ${ddmm(o.fecha_listo_entrega)}` : "" }));
  meter(listasParaEntregar, (o) => ({ estado: "Listo", clase: "l", lista: true, detalle: o.fecha_listo_entrega ? `lista ${ddmm(o.fecha_listo_entrega)}` : "" }));
  meter(porTrabajar, (o) => ({ estado: o.estado === "En proceso" ? "En proceso" : "Pendiente por trabajar", clase: o.estado === "En proceso" ? "p" : "t", detalle: textoDias(diasDesde(o.fecha)) }));
  const grupos = {};
  for (const x of enLista) {
    const clave = x.o.cliente_id || `n:${x.o.cliente_nombre_snapshot || ""}`;
    (grupos[clave] ||= { clave, nombre: x.o.cliente_nombre_snapshot || "", ordenes: [], dias: 0 }).ordenes.push({
      id: x.o.id,
      no: x.o.no_orden_fisico ?? x.o.folio,
      equipo: tipoEquipoLabel(x.o.tipo_equipo, x.o.tipo_equipo_otro),
      estado: x.estado,
      clase: x.clase,
      lista: !!x.lista,
      detalle: x.detalle,
    });
    grupos[clave].dias = Math.max(grupos[clave].dias, diasDesde(x.o.fecha));
  }
  const porCliente = Object.values(grupos)
    .map((g) => ({ ...g, ordenes: [...g.ordenes].sort((x, y) => (Number(String(x.no ?? "").replace(/\D/g, "")) || 0) - (Number(String(y.no ?? "").replace(/\D/g, "")) || 0)) }))
    .sort((a, b) => b.ordenes.length - a.ordenes.length || b.dias - a.dias);
  return porCliente;
}
