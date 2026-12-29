"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { tipoEquipoLabel } from "@/lib/tipo-equipo";
import { motivoNoConciliable, codigosDeOrden, faltaSQLConciliacion, esCotizacion, numeroDeOrden, facturaValida, textoCotizacion } from "@/lib/conciliacion";
import { resultadoBot } from "@/lib/bot-conciliacion";
import { IconCheck } from "@/components/icons";
import BotConciliacion from "@/components/BotConciliacion";
import NotasConciliacion from "@/components/NotasConciliacion";
import NombreUsuario from "@/components/NombreUsuario";

// V139: Conciliación (maqueta V181, "1. pero pon que el número de orden,
// número de factura y los códigos a cobrar sea lo que más resalte. Al final
// es lo que nos dice qué es lo que debe figurar en la factura que vamos a ir
// viendo en ADM"). Arriba: No. de orden y No. de factura, grandes; debajo, los
// códigos a cobrar; lo demás (cliente, equipo, fecha) chiquito.
// V147 (maqueta V187, pestaña 2, "ok"; foto de la 2205 y la 2206: "cuando
// órdenes compartan un mismo número de factura, pónmelo junto para
// conciliarlo junto"): las órdenes con el mismo No. de factura salen en una
// sola tarjeta y se concilian juntas; solo en ese caso pregunta antes ("que solo
// salga eso cuando sean varias órdenes en una misma factura"). Después de
// conciliar, un aviso con "Deshacer". Pestaña 5: si el número es la cotización,
// dice "Cot. 2111" en rojo.
// V150 (foto de la 02190 y la 2040: "se ven muy diferentes en base a cuando es
// una sola orden o varias"; maqueta V190, "1. C"): la misma tarjeta compacta
// siempre: la factura en una banda arriba y cada orden en pocas líneas.
const POR_PAGINA = 30;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function fechaCorta(f) {
  if (!f) return "";
  const s = String(f);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

const normal = (x) =>
  String(x ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function coincide(o, q) {
  const t = normal(q).trim();
  if (!t) return true;
  const texto = normal(
    [
      o.no_orden_fisico,
      o.folio,
      o.factura,
      o.cotizacion,
      o.cliente_nombre_snapshot,
      ...codigosDeOrden(o).map((c) => `${c.codigo} ${c.descripcion}`),
      ...(Array.isArray(o.conciliacion_notas) ? o.conciliacion_notas.map((n) => n?.texto) : []),
    ].join(" ")
  );
  return t.split(/\s+/).every((p) => texto.includes(p));
}

const numDe = (o) => o.no_orden_fisico ?? o.folio;
const claveFactura = (o) => (facturaValida(o.factura, o.cotizacion) ? `f:${String(o.factura).trim().toUpperCase()}` : `o:${o.id}`);
const lista2 = (nums) => (nums.length <= 1 ? nums.join("") : `${nums.slice(0, -1).join(", ")} y ${nums[nums.length - 1]}`);

function equipoDe(o) {
  return [tipoEquipoLabel(o.tipo_equipo, o.tipo_equipo_otro), [o.equipo_marca_snapshot, o.equipo_modelo_snapshot].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(" · ");
}

// Las notas de varias órdenes juntas (una nota puesta en el grupo queda en cada orden: se enseña una vez).
function notasJuntas(ordenes) {
  const vistas = new Set();
  const out = [];
  for (const o of ordenes) {
    for (const n of Array.isArray(o.conciliacion_notas) ? o.conciliacion_notas : []) {
      const k = `${n?.texto}|${n?.usuario}|${String(n?.creado_en || "").slice(0, 16)}`;
      if (vistas.has(k)) continue;
      vistas.add(k);
      out.push(n);
    }
  }
  return out.sort((a, b) => String(a?.creado_en || "").localeCompare(String(b?.creado_en || "")));
}

function Codigos({ o }) {
  const codigos = codigosDeOrden(o);
  if (!codigos.length) return <div className="conc-sin-codigos">Esta orden no tiene códigos a cobrar.</div>;
  return codigos.map((c, i) => (
    <div key={i} className="conc-codigo">
      <b>{c.codigo}</b>
      {c.descripcion && <span>{c.descripcion}</span>}
    </div>
  ));
}

export default function ConciliacionClient({ ordenesIniciales, faltaSQL, faltaNotas, soloVer, bot = null }) {
  const supabase = useMemo(() => createClient(), []);
  const [ordenes, setOrdenes] = useState(ordenesIniciales || []);
  const [pest, setPest] = useState("por");
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState("viejas");
  const [cuantos, setCuantos] = useState(POR_PAGINA);
  const [trabajando, setTrabajando] = useState(null);
  const [deshacer, setDeshacer] = useState(null);
  const [confirmar, setConfirmar] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [error, setError] = useState("");
  const reloj = useRef(null);

  const por = ordenes.filter((o) => !o.conciliada_en);
  const hechas = ordenes.filter((o) => !!o.conciliada_en);
  const base = pest === "por" ? por : hechas;

  // Grupos por No. de factura (las que no tienen una factura válida van solas).
  const grupos = useMemo(() => {
    const m = new Map();
    base.forEach((o, i) => {
      const k = claveFactura(o);
      if (!m.has(k)) m.set(k, { clave: k, ordenes: [], primera: i });
      m.get(k).ordenes.push(o);
    });
    let l = [...m.values()].filter((g) => g.ordenes.some((o) => coincide(o, q)));
    if (pest === "hechas") {
      const ult = (g) => g.ordenes.map((o) => String(o.conciliada_en)).sort().pop();
      return l.sort((a, b) => ult(b).localeCompare(ult(a)));
    }
    // V144 (nota del 22-dic: "que nos permita filtrar por número de orden"): también por No. de orden.
    const menor = (g) => Math.min(...g.ordenes.map(numeroDeOrden));
    if (orden === "nmenor") return l.sort((a, b) => menor(a) - menor(b));
    if (orden === "nmayor") return l.sort((a, b) => menor(b) - menor(a));
    l = l.sort((a, b) => a.primera - b.primera);
    return orden === "nuevas" ? l.reverse() : l;
  }, [base, q, pest, orden]);
  const visibles = grupos.slice(0, cuantos);

  function avisar(texto, alDeshacer = null) {
    clearTimeout(reloj.current);
    setAviso({ texto, alDeshacer });
    reloj.current = setTimeout(() => setAviso(null), alDeshacer ? 7000 : 2600);
  }

  // Concilia (o deshace) una o varias órdenes; con `silencio` no avisa (para "Deshacer" del aviso).
  async function cambiar(ords, conciliar, { silencio = false } = {}) {
    setError("");
    const clave = ords.map((o) => o.id).join(",");
    setTrabajando(clave);
    const hechasAhora = [];
    let fallo = null;
    for (const o of ords) {
      const { data, error: e } = await supabase.rpc("conciliar_orden", { p_orden: o.id, p_conciliar: conciliar });
      if (e) {
        fallo = e;
        break;
      }
      hechasAhora.push({ id: o.id, conciliada_en: data?.conciliada_en || null, conciliada_por_nombre: data?.conciliada_por_nombre || null });
    }
    setTrabajando(null);
    setDeshacer(null);
    setConfirmar(null);
    if (hechasAhora.length) {
      const porId = new Map(hechasAhora.map((h) => [h.id, h]));
      setOrdenes((prev) => prev.map((x) => (porId.has(x.id) ? { ...x, ...porId.get(x.id) } : x)));
    }
    if (fallo) {
      setError(faltaSQLConciliacion(fallo) ? "Falta correr en Supabase el SQL de la V139 (todo_v139_una_sola_vez.sql)." : fallo.message || "No se pudo guardar.");
      return;
    }
    if (silencio) {
      avisar(ords.length > 1 ? "Listo, volvieron a \"Por conciliar\"." : "Listo, volvió a \"Por conciliar\".");
      return;
    }
    const nums = lista2(ords.map(numDe));
    if (conciliar) {
      avisar(ords.length > 6 ? `${ords.length} órdenes conciliadas.` : ords.length > 1 ? `Órdenes ${nums} conciliadas.` : `Orden ${nums} conciliada.`, () => cambiar(ords, false, { silencio: true }));
    } else {
      avisar(ords.length > 1 ? `Órdenes ${nums} volvieron a "Por conciliar".` : `Orden ${nums} volvió a "Por conciliar".`);
    }
  }

  // V145 (maqueta V184): notas de conciliación (migration_127). En un grupo, la nota queda en cada orden.
  async function guardarNota(ords, texto) {
    const nuevas = new Map();
    for (const o of ords) {
      const { data, error: e } = await supabase.rpc("nota_conciliacion_orden", { p_orden: o.id, p_texto: texto });
      if (e) {
        return {
          error: /nota_conciliacion_orden|conciliacion_notas|schema cache|Could not find/i.test(e.message || "")
            ? "Falta correr en Supabase el SQL de la V145 (todo_v145_una_sola_vez.sql)."
            : e.message || "No se pudo guardar la nota.",
        };
      }
      nuevas.set(o.id, Array.isArray(data) ? data : null);
    }
    setOrdenes((prev) => prev.map((x) => (nuevas.has(x.id) && nuevas.get(x.id) ? { ...x, conciliacion_notas: nuevas.get(x.id) } : x)));
    return { ok: true };
  }

  const cambiarPest = (p) => {
    setPest(p);
    setCuantos(POR_PAGINA);
    setConfirmar(null);
    setDeshacer(null);
  };

  // La banda de arriba: la factura con su cliente; en rojo, si lo que hay es la
  // cotización ("Cot. 2111") o si todavía no tiene un No. de factura.
  function Banda({ ords, cliente }) {
    const o = ords[0];
    const mal = !!motivoNoConciliable(o);
    const numero = String(o.factura || "").trim();
    // V151: lo que dijo Bot Gus (si no han cambiado la factura ni los códigos).
    const dice = !mal && !o.conciliada_en && ords.every((x) => resultadoBot(x)?.estado === resultadoBot(o)?.estado) ? resultadoBot(o)?.estado : null;
    return (
      <div className={`conc-banda${mal ? " conc-banda-mal" : ""}`}>
        <b>{esCotizacion(o) ? textoCotizacion(o.factura) : numero ? `Factura ${numero}` : "Sin factura"}</b>
        {mal ? !o.conciliada_en && <span>Falta el No. de factura</span> : cliente && <span>{cliente}</span>}
        {dice && <i className={`bot-chip${dice === "cuadra" ? "" : " bot-chip-mal"}`}>{dice === "cuadra" ? "Cuadra" : "No cuadra"}</i>}
      </div>
    );
  }

  function Datos({ o, conCliente }) {
    const equipo = equipoDe(o);
    return (
      <div className="conc-datos">
        {[
          conCliente ? o.cliente_nombre_snapshot || "—" : "",
          equipo,
          o.fecha_entrega_cliente ? `entregada el ${fechaCorta(o.fecha_entrega_cliente)}` : "",
          o.cotizacion && String(o.cotizacion).trim() !== String(o.factura || "").trim() ? `cotización ${o.cotizacion}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </div>
    );
  }

  const BotonConciliar = ({ ords, texto, alTocar, disabled }) => (
    <button className="btn btn-primary conc-btn-ok" disabled={disabled || faltaSQL || trabajando === ords.map((o) => o.id).join(",")} onClick={alTocar}>
      {trabajando === ords.map((o) => o.id).join(",") ? (
        "Conciliando…"
      ) : (
        <>
          <IconCheck size={17} /> {texto}
        </>
      )}
    </button>
  );

  function AccionesConciliada({ g }) {
    const ords = g.ordenes;
    const n = ords.length;
    if (soloVer) return null;
    return deshacer === g.clave ? (
      <>
        <button className="btn btn-danger" disabled={!!trabajando} onClick={() => cambiar(ords, false)}>
          {n > 1 ? `Sí, deshacer las ${n}` : "Sí, deshacer"}
        </button>
        <button className="btn btn-secondary" onClick={() => setDeshacer(null)}>
          No
        </button>
      </>
    ) : (
      <button className="btn btn-secondary" disabled={faltaSQL} onClick={() => setDeshacer(g.clave)}>
        {n > 1 ? `Deshacer las ${n}` : "Deshacer"}
      </button>
    );
  }

  return (
    <>
      {bot && (
        <BotConciliacion
          bot={bot}
          ordenes={ordenes}
          trabajando={trabajando}
          conciliar={(ords) => cambiar(ords, true)}
          alActualizar={(cambios) => {
            const m = new Map(cambios.map((c) => [c.id, c]));
            setOrdenes((prev) => prev.map((x) => (m.has(x.id) ? { ...x, ...m.get(x.id) } : x)));
          }}
        />
      )}

      <div className="conc-pestanas" role="tablist">
        <button role="tab" aria-selected={pest === "por"} onClick={() => cambiarPest("por")}>
          Por conciliar ({por.length.toLocaleString("es-DO")})
        </button>
        <button role="tab" aria-selected={pest === "hechas"} onClick={() => cambiarPest("hechas")}>
          Conciliadas ({hechas.length.toLocaleString("es-DO")})
        </button>
      </div>

      <div className="conc-filtros">
        <input
          type="search"
          placeholder="Buscar por No. de orden, factura, cliente o código"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setCuantos(POR_PAGINA);
          }}
          aria-label="Buscar"
        />
        {pest === "por" && (
          <select value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Orden de la lista">
            <option value="viejas">Más viejas primero</option>
            <option value="nuevas">Más nuevas primero</option>
            <option value="nmenor">No. de orden (menor a mayor)</option>
            <option value="nmayor">No. de orden (mayor a menor)</option>
          </select>
        )}
      </div>

      {error && <div className="error-box" style={{ marginBottom: 10 }}>{error}</div>}

      {!visibles.length && (
        <div className="empty">
          {q ? "Nada con esa búsqueda." : pest === "por" ? "No queda ninguna orden por conciliar." : "Todavía no se ha conciliado ninguna orden."}
        </div>
      )}

      {visibles.map((g) => {
        const ords = g.ordenes;
        const n = ords.length;
        const o = ords[0];
        const hecha = !!o.conciliada_en;
        const motivo = motivoNoConciliable(o); // solo en una orden sola: los grupos son de facturas válidas
        const factura = String(o.factura || "").trim();
        const mismoCliente = ords.every((x) => (x.cliente_nombre_snapshot || "") === (o.cliente_nombre_snapshot || ""));
        const clienteArriba = mismoCliente && !motivo;
        const quienes = [...new Set(ords.map((x) => x.conciliada_por_nombre || "—"))];
        return (
          <div key={g.clave} className={`card conc-orden conc-tarjeta${hecha ? " conc-hecha" : ""}`}>
            <Banda ords={ords} cliente={clienteArriba ? o.cliente_nombre_snapshot || "—" : ""} />
            <div className="conc-cuerpo">
              {ords.map((x) => (
                <div key={x.id} className="conc-fila">
                  <div className="conc-fila-num">
                    <b>No. {numDe(x)}</b>
                    <Link href={`/app-clientes/ordenes/${x.id}`} className="conc-ver">
                      Ver orden
                    </Link>
                  </div>
                  <Codigos o={x} />
                  <Datos o={x} conCliente={!clienteArriba} />
                </div>
              ))}
              {!hecha && motivo && !esCotizacion(o) && (
                <div className="conc-motivo">
                  {factura ? `${motivo} ` : ""}El No. de factura se pone en la ficha, con "Ver orden".
                </div>
              )}
              <NotasConciliacion
                notas={n > 1 ? notasJuntas(ords) : o.conciliacion_notas}
                puede={!soloVer && !faltaNotas}
                guardar={(t) => guardarNota(ords, t)}
                etiqueta={n > 1 ? `queda en las ${n}` : ""}
              />
              {hecha && (
                <div className="conc-quien">
                  {n === 1 ? "Conciliada" : n === 2 ? "Las 2 conciliadas" : `Las ${n} conciliadas`} por{" "}
                  {quienes.map((x, i) => (
                    <span key={x}>
                      {i > 0 ? ", " : ""}
                      <NombreUsuario nombre={x} />
                    </span>
                  ))}{" "}
                  el {fechaCorta(o.conciliada_en)}
                </div>
              )}
              {!soloVer &&
                (hecha ? (
                  <div className="conc-acciones">
                    <AccionesConciliada g={g} />
                  </div>
                ) : confirmar === g.clave ? (
                  <div className="conc-confirmar">
                    <b>
                      ¿Conciliar las {n} órdenes (No. {lista2(ords.map(numDe))}) con la factura {factura}?
                    </b>
                    <div className="conc-acciones">
                      <BotonConciliar ords={ords} texto={`Sí, conciliar las ${n}`} alTocar={() => cambiar(ords, true)} />
                      <button className="btn btn-secondary" onClick={() => setConfirmar(null)}>
                        No
                      </button>
                    </div>
                  </div>
                ) : (
                  // Una orden sola concilia de una vez; varias preguntan antes (V147).
                  <div className="conc-acciones">
                    <BotonConciliar
                      ords={ords}
                      texto={n > 1 ? `Conciliar las ${n}` : "Conciliar"}
                      disabled={!!motivo}
                      alTocar={() => (n > 1 ? setConfirmar(g.clave) : cambiar(ords, true))}
                    />
                  </div>
                ))}
            </div>
          </div>
        );
      })}

      {grupos.length > cuantos && (
        <button className="btn btn-secondary conc-mas" onClick={() => setCuantos((x) => x + POR_PAGINA)}>
          Ver más ({(grupos.length - cuantos).toLocaleString("es-DO")})
        </button>
      )}

      {aviso && (
        <div className="conc-aviso" role="status">
          <span>{aviso.texto}</span>
          {aviso.alDeshacer && (
            <button
              type="button"
              className="conc-aviso-deshacer"
              onClick={() => {
                const f = aviso.alDeshacer;
                setAviso(null);
                f();
              }}
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </>
  );
}
