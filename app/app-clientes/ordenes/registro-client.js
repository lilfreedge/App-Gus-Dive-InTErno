"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatFechaDDMMAAAADeDate } from "@/lib/format";
import { tipoEquipoLabel } from "@/lib/tipo-equipo";
import { IconRefresh } from "@/components/icons";
import { coincideOrden } from "@/lib/buscar-orden";
import AsignarOrden from "@/components/AsignarOrden";
import { nombreCorto } from "@/lib/tecnicos";
import BotonAvisarWhatsApp from "@/components/BotonAvisarWhatsApp";
import { textoAvisado } from "@/lib/avisos-tecnicos";
import { estaAfuera, salioATaller } from "@/lib/ordenes-estado";

const BADGE_ESTADO = {
  "Pendiente por trabajar": "badge-rojo",
  "En proceso": "badge-amarillo",
  "Pendiente por despachar": "badge-azul",
  "Pendiente por verificar para despachar": "badge-rojo",
  "En Hold": "badge-rojo",
  Entregado: "badge-verde",
};

// Pestañas (pedido explícito, mid-flow: "agrega aqui junto a abiertas,
// pendientes por trabajar, pendientes por entregar. agrega todo lo demas
// que hay en inicio y que sea clickeable asi") -- las 3 últimas replican
// las secciones que ya existían en Inicio (Órdenes en espera/Hold, En
// prueba hidrostática, Enviadas a reparación), con el mismo criterio de
// filtro que usa esa pantalla.
//
// "Abiertas" se sacó de esta fila de pestañas (feedback sobre v40, pedido
// explícito: "ordenes abiertas ponlo entre registro de ordenes y
// registrar orden") -- vive en el encabezado de arriba, entre el título y
// el botón "+ Registrar orden", en vez de ser una pestaña más entre seis.
// (Nota v42/28-sep: ese encabezado, junto con el título y "+ Registrar
// orden", se movió de ordenes/page.js a este componente -- ver más abajo,
// "Órdenes abiertas" necesitaba compartir el estado `tab` para poder ser
// clickeable, y page.js es un server component, no puede tener ese estado.)
//
// "Órdenes cerradas" se agregó al final (feedback sobre v40, pedido
// explícito: "agrega boton de ordenes cerradas despues de Enviadas a
// reparacion") -- antes se había decidido no agregarla para no duplicar
// Historial de órdenes, pero el usuario la pidió igual; usa una lista
// aparte (`cerradas`, ver prop más abajo) porque el resto de las pestañas
// trabaja sobre `ordenes`, que el server sigue trayendo sin las Entregado.
const TABS = [
  { clave: "por_trabajar", label: "Pendientes por trabajar" },
  { clave: "por_entregar", label: "Pendientes por entregar" },
  { clave: "en_hold", label: "En Hold" },
  { clave: "hidrostatica", label: "En prueba hidrostática" },
  { clave: "reparacion", label: "Enviadas a reparación" },
  { clave: "cerradas", label: "Órdenes cerradas" },
];

// Opciones de orden (feedback en vivo, 29-sep-2026, pedido explícito:
// "pon que se pueda filtrar por: No. de orden, mas recientes primero/
// ultimo, orden alfabetico") -- en un principio se agregaron las 4.
// **Nota (30-sep-2026): se quitaron "Más recientes primero" y "Más
// antiguas primero"** (pedido explícito: "Quitemos del filtro 'mas
// antiguas primero' y 'mas recientes primero'"), quedando solo estas 2.
// La pestaña "Órdenes cerradas" muestra las últimas 100 (como antes); el
// buscador sí busca en todas (V31).
const CERRADAS_EN_PESTANA = 100;

const SORTS = [
  // V31: "Ordenar: ..." para que no se confunda con el buscador ("B. si").
  { clave: "no_orden", label: "Ordenar: No. de orden" },
  { clave: "alfabetico", label: "Ordenar: A-Z cliente" },
];

// Criterio de cada pestaña (menos "cerradas", que ya es su propia lista, y
// "todas"/Órdenes abiertas, que es `ordenes` sin filtrar) -- centralizado
// acá para que el conteo que se muestra en cada botón (pedido explícito,
// 28-sep-2026: "pon que aparezcan las cantidades en cada filtro, asi como
// estan en Ordenes abiertas") use exactamente el mismo criterio que ya usa
// el filtro de la lista de abajo, en vez de mantener la misma lógica
// escrita dos veces y arriesgar que se desincronicen.
const CRITERIOS = {
  // Mismo criterio que Inicio: excluye las que ya salieron a
  // hidrostática/reparación y no han vuelto -- esas se cuentan en su
  // propia pestaña, no acá también.
  por_trabajar: (o) =>
    (o.estado === "Pendiente por trabajar" || o.estado === "En proceso") &&
    !estaAfuera(o),
  por_entregar: (o) => o.estado === "Pendiente por despachar",
  en_hold: (o) => o.en_espera,
  hidrostatica: (o) => o.fecha_envio_hidrostatica && !o.fecha_retorno_tienda,
  reparacion: (o) => salioATaller(o) && !o.fecha_retorno_tienda,
  // V34: las abiertas que todavía no tienen técnico (solo la ve quien puede
  // asignar).
  sin_asignar: (o) => !o.tecnico_asignado_id,
};

// Cola de trabajo de "Registro" (23-sep-2026, pedido explícito tras
// probar v24 en vivo): ordenes ya viene sin las Entregado (filtradas en
// el server). Acá solo se reparten entre las pestañas + el buscador de
// cliente, todo combinado (tab Y búsqueda a la vez). `puedeRegistrar`
// nueva (v42/28-sep, ver nota arriba) -- antes vivía solo en page.js, para
// el botón "+ Registrar orden" que ahora también se arma acá.
export default function RegistroClient({
  ordenes,
  cerradas = [],
  puedeActualizarEstado = true,
  puedeRegistrar = false,
  puedeAsignar = false,
  tecnicos = [],
  avisos = {},
  miNombre = "",
}) {
  const [tab, setTab] = useState("por_trabajar");
  const [q, setQ] = useState("");
  // Default "no_orden" (30-sep-2026) -- antes "fecha_asc", pero esa opción
  // ya no existe (ver nota en SORTS arriba).
  const [sort, setSort] = useState("no_orden");

  // Cuenta de cada pestaña, sin importar cuál esté activa ni el buscador
  // de cliente (mismo criterio que ya usaba la píldora "Órdenes abiertas":
  // un total sin filtrar por texto) -- así cada botón muestra su propio
  // número todo el tiempo, no solo el de la pestaña seleccionada.
  const conteos = useMemo(
    () => ({
      todas: ordenes.length,
      por_trabajar: ordenes.filter(CRITERIOS.por_trabajar).length,
      por_entregar: ordenes.filter(CRITERIOS.por_entregar).length,
      en_hold: ordenes.filter(CRITERIOS.en_hold).length,
      hidrostatica: ordenes.filter(CRITERIOS.hidrostatica).length,
      reparacion: ordenes.filter(CRITERIOS.reparacion).length,
      sin_asignar: ordenes.filter(CRITERIOS.sin_asignar).length,
      cerradas: Math.min(cerradas.length, CERRADAS_EN_PESTANA),
    }),
    [ordenes, cerradas]
  );

  const filtrados = useMemo(() => {
    const query = q.trim();
    let base;
    if (query) {
      // V31 (confirmado "a. en todas"): mientras haya algo escrito, busca en
      // TODAS las órdenes, abiertas y cerradas, sin importar la pestaña.
      base = [...ordenes, ...cerradas].filter((o) => coincideOrden(o, query));
    } else {
      base = tab === "cerradas" ? cerradas.slice(0, CERRADAS_EN_PESTANA) : ordenes;
      // tab === "todas" (Órdenes abiertas, ver más abajo) no filtra nada más
      // -- muestra todo lo que no está Entregado, sin dividir por categoría.
      if (tab !== "cerradas" && tab !== "todas" && CRITERIOS[tab]) {
        base = base.filter(CRITERIOS[tab]);
      }
    }
    base = [...base].sort((a, b) => {
      if (sort === "alfabetico") return (a.cliente_nombre_snapshot || "").localeCompare(b.cliente_nombre_snapshot || "");
      return (Number(a.no_orden_fisico ?? a.folio) || 0) - (Number(b.no_orden_fisico ?? b.folio) || 0); // no_orden (default)
    });
    return base;
  }, [ordenes, cerradas, tab, q, sort]);

  return (
    <div>
      {/* Título + "Órdenes abiertas" + "+ Registrar orden" -- movidos acá
          desde ordenes/page.js (v42/28-sep) para que "Órdenes abiertas"
          pueda ser clickeable y compartir el estado `tab` de abajo. */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 10, flexWrap: "wrap" }}>
        <h1 className="page-title" style={{ margin: 0 }}>Registro de Órdenes</h1>
        {/* "Ver todas" (renombrado de "Órdenes abiertas", feedback en vivo,
            29-sep-2026, pedido explícito: "cambiar 'ordenes abiertas' por
            'ver todas'") -- mismo botón, mismo criterio (todo lo que no
            está Entregado), solo cambia la etiqueta. Historia previa
            (feedback sobre v40 / v42) -- ver conteos.todas más arriba. */}
        <button
          type="button"
          className={`period-btn ${tab === "todas" ? "period-btn-active" : ""}`}
          onClick={() => setTab("todas")}
          style={{ flex: "0 0 auto", padding: "9px 16px", whiteSpace: "nowrap" }}
        >
          Ver todas ({conteos.todas})
        </button>
        {puedeRegistrar && (
          <Link href="/app-clientes/ordenes/nueva">
            <button className="btn btn-primary" type="button" style={{ marginTop: 0 }}>
              + Registrar orden
            </button>
          </Link>
        )}
      </div>

      {/* flexWrap (pedido explícito, mid-flow: "que se vea cuadrado todo")
          -- con 6 pestañas ya no caben en una sola fila; envuelven de a 3
          por fila (flex-basis ~30%) para que las dos filas queden parejas,
          en vez de una fila larga apretada o una pestaña sola y suelta. */}
      <div className="period-toggle" style={{ marginBottom: 14, flexWrap: "wrap", rowGap: 8 }}>
        {TABS.map((t) => (
          <button
            key={t.clave}
            type="button"
            className={`period-btn ${tab === t.clave ? "period-btn-active" : ""}`}
            onClick={() => setTab(t.clave)}
            style={{ flex: "1 1 30%" }}
          >
            {t.label} ({conteos[t.clave]})
          </button>
        ))}
        {/* V34 (maqueta-v34.html, parte B): pestaña "Sin asignar", a lo
            ancho, solo para quien puede asignar. */}
        {puedeAsignar && (
          <button
            type="button"
            className={`period-btn ${tab === "sin_asignar" ? "period-btn-active" : ""}`}
            onClick={() => setTab("sin_asignar")}
            style={{ flex: "1 1 100%" }}
          >
            Sin asignar ({conteos.sin_asignar})
          </button>
        )}
      </div>

      {/* Búsqueda y orden al mismo nivel, con el control de orden más chico
          y sutil (feedback en vivo, 29-sep-2026, pedido explícito: "pon el
          filtro mas sutil... pon el search y el filtrar al mismo nivel, que
          el boton de filtrar sea mas chico") -- antes eran 2 bloques
          apilados, con un <select> de ancho completo y su propia etiqueta
          "Ordenar por" arriba, mucho más protagonismo del que necesita un
          ajuste secundario. El buscador sigue siendo lo principal (flex: 1);
          el de orden queda angosto y discreto al lado, con aria-label en
          vez de <label> visible. */}
      <div className="reg-buscar" style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <input
          type="text"
          placeholder="Buscar cliente o No. de orden..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ marginTop: 0, marginBottom: 0, flex: 1, minWidth: 0 }}
        />
        <select
          id="sort_ordenes"
          aria-label="Ordenar por"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          style={{
            marginTop: 0,
            marginBottom: 0,
            width: "auto",
            flexShrink: 0,
            fontSize: 12.5,
            padding: "8px 10px",
            color: "var(--texto-suave)",
          }}
        >
          {SORTS.map((s) => (
            <option key={s.clave} value={s.clave}>{s.label}</option>
          ))}
        </select>
      </div>

      <div className="card">
        {filtrados.length === 0 ? (
          <div className="empty">
            {q.trim()
              ? "Ninguna orden coincide con esa búsqueda."
              : tab === "cerradas"
              ? "No hay órdenes cerradas recientes."
              : ordenes.length === 0
                ? "No hay órdenes abiertas."
                : "Ninguna orden coincide con esos filtros."}
          </div>
        ) : (
          filtrados.map((o) => (
            <div key={o.id} className="list-item" style={{ display: "flex", alignItems: "center", gap: 14 }}>
              {/* `flex: 1` en el link (feedback en vivo, 29-sep-2026, pedido
                  explícito: "que el estado... salga a la derecha, alineados.
                  Y el boton de actualizar el seguimiento justo a la
                  izquierda del boton") -- antes ni el link ni el grupo de
                  abajo llevaban flex, así que el botón y el sello quedaban
                  pegados al texto en vez de alineados contra el borde
                  derecho de la fila. Ahora el título ocupa todo el espacio
                  libre y el grupo [botón + sello] queda siempre pegado a la
                  derecha, uno junto al otro. */}
              <div style={{ flex: 1, minWidth: 0 }}>
              <Link
                href={`/app-clientes/ordenes/${o.id}?desde=registro`}
                style={{ display: "block", textDecoration: "none", color: "inherit" }}
              >
                <span className="list-item-title">
                  <span className="folio-tag">No. {o.no_orden_fisico ?? o.folio}</span>
                  {o.cliente_nombre_snapshot} — {tipoEquipoLabel(o.tipo_equipo, o.tipo_equipo_otro)}
                </span>
                {/* V82 (pedido explícito: "en el celular se ve apretado...
                    asegúrate de que se vea todo bien en el celular") -- en
                    el celular el sello del estado baja debajo del nombre
                    para que el nombre tenga espacio; en la computadora
                    sigue a la derecha (ver .reg-sello-* en globals.css). */}
                <div className="reg-sello-movil">
                  <span className={`badge ${BADGE_ESTADO[o.estado_ver || o.estado] || ""}`}>{o.estado_ver || o.estado}</span>
                </div>
                <div className="list-item-bottom">
                  {/* Folio quitado de aquí (pedido explícito, 27-sep-2026:
                      "borra el folio de aqui, ponlo invisible") -- en esta
                      lista ya no se muestra, solo el No. de orden del
                      talonario (arriba) y la fecha. */}
                  <div className="list-item-meta">{formatFechaDDMMAAAADeDate(o.fecha)}</div>
                </div>
              </Link>
              {/* V34 -- técnico asignado (maqueta-v34.html, parte B).
                  "Asignar ▾" / "Cambiar" solo con el permiso; los demás ven
                  a quién está asignada. Las entregadas no se asignan. */}
              {o.estado !== "Entregado" && (o.tecnico_asignado_id || puedeAsignar) && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 3, fontSize: 12, flexWrap: "wrap" }}>
                  {o.tecnico_asignado_id ? (
                    <span style={{ color: "var(--texto-suave)" }}>
                      Técnico: <b style={{ color: "var(--texto)" }}>{nombreCorto(o.tecnico_nombre)}</b>
                    </span>
                  ) : (
                    <span style={{ color: "#b5691f", fontWeight: 700 }}>Sin asignar</span>
                  )}
                  {puedeAsignar && (
                    <AsignarOrden
                      ordenId={o.id}
                      numero={o.no_orden_fisico ?? o.folio}
                      tecnicoActualId={o.tecnico_asignado_id}
                      tecnicos={tecnicos}
                      estilo="chip"
                      orden={o}
                      miNombre={miNombre}
                    />
                  )}
                  {/* V37: si al técnico ya se le avisó por WhatsApp. */}
                  {o.tecnico_asignado_id &&
                    (avisos[o.id] ? (
                      <span style={{ color: "var(--verde)", fontWeight: 700 }}>
                        · {textoAvisado(avisos[o.id].created_at, avisos[o.id].medio)} ✓
                      </span>
                    ) : (
                      <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ color: "#b5691f", fontWeight: 700, whiteSpace: "nowrap" }}>· Sin avisar</span>
                        {puedeAsignar && (
                          <BotonAvisarWhatsApp
                            estilo="link"
                            orden={o}
                            tecnico={
                              tecnicos.find((t) => t.id === o.tecnico_asignado_id) || {
                                id: o.tecnico_asignado_id,
                                full_name: o.tecnico_nombre,
                              }
                            }
                            miNombre={miNombre}
                          />
                        )}
                      </span>
                    ))}
                </div>
              )}
              </div>
              {/* Shortcut a "Actualizar estado de orden" (item 11, pedido
                  explícito, 25-sep-2026: "poner boton aqui tipo shortcut
                  para llegar a 'Actualizar estado de orden', en cada
                  orden") -- evita tener que entrar primero a la ficha.
                  ?from=registro (item 11a) le dice a esa pantalla que la
                  miga de pan debe decir "Registro de Órdenes", no "Listado
                  de órdenes". Ícono de refrescar (item 3, pedido explícito,
                  27-sep-2026: "cambiar icono de seguimiento en registro de
                  ordenes... quiero algo relacionado con 'actualizar
                  estado'") -- antes era un check (26-sep-2026, para
                  diferenciarlo del lápiz de "Editar/anular la orden"), pero
                  el usuario pidió algo más asociado a "actualizar estado".
                  Oculto sin el permiso equipos_clientes_actualizar_estado
                  (ronda grande de feedback, 27-sep-2026, pedido explícito).
                  Más grande y azul (28-sep-2026, pedido explícito: "quiero
                  hacer el boton de 'actualizar orden' un poco mas
                  llamativo... mas grande y con color azul?") -- ver
                  .icon-btn-azul en globals.css. */}
              {/* Botón + sello agrupados y pegados a la derecha (ver nota
                  arriba en el Link del título). */}
              <span style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                {puedeActualizarEstado && (
                  <Link
                    href={`/app-clientes/ordenes/${o.id}/editar?from=registro`}
                    className="icon-btn icon-btn-azul"
                    aria-label="Actualizar estado de orden"
                    title="Actualizar estado de orden"
                    style={{ flexShrink: 0 }}
                  >
                    <IconRefresh size={17} />
                  </Link>
                )}
                <span className={`badge reg-sello-compu ${BADGE_ESTADO[o.estado_ver || o.estado] || ""}`} style={{ flexShrink: 0 }}>
                  {o.estado_ver || o.estado}
                </span>
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
