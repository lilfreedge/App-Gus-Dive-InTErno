"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { tipoEquipoLabel } from "@/lib/tipo-equipo";
import { motivoNoConciliable, codigosDeOrden, faltaSQLConciliacion } from "@/lib/conciliacion";

// V139: Conciliación (maqueta V181, "1. pero pon que el número de orden,
// número de factura y los códigos a cobrar sea lo que más resalte. Al final
// es lo que nos dice qué es lo que debe figurar en la factura que vamos a ir
// viendo en ADM"). Arriba: No. de orden y No. de factura, grandes; debajo, los
// códigos a cobrar; lo demás (cliente, equipo, fecha) chiquito.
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
    [o.no_orden_fisico, o.folio, o.factura, o.cotizacion, o.cliente_nombre_snapshot, ...codigosDeOrden(o).map((c) => `${c.codigo} ${c.descripcion}`)].join(" ")
  );
  return t.split(/\s+/).every((p) => texto.includes(p));
}

export default function ConciliacionClient({ ordenesIniciales, faltaSQL, soloVer }) {
  const supabase = useMemo(() => createClient(), []);
  const [ordenes, setOrdenes] = useState(ordenesIniciales || []);
  const [pest, setPest] = useState("por");
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState("viejas");
  const [cuantos, setCuantos] = useState(POR_PAGINA);
  const [trabajando, setTrabajando] = useState(null);
  const [deshacer, setDeshacer] = useState(null);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");

  const por = ordenes.filter((o) => !o.conciliada_en);
  const hechas = ordenes.filter((o) => !!o.conciliada_en);
  const base = pest === "por" ? por : hechas;
  const lista = useMemo(() => {
    const l = base.filter((o) => coincide(o, q));
    if (pest === "hechas") return [...l].sort((a, b) => String(b.conciliada_en).localeCompare(String(a.conciliada_en)));
    return orden === "nuevas" ? [...l].reverse() : l;
  }, [base, q, pest, orden]);
  const visibles = lista.slice(0, cuantos);

  function avisar(t) {
    setAviso(t);
    setTimeout(() => setAviso(""), 2600);
  }

  async function cambiar(o, conciliar) {
    setError("");
    setTrabajando(o.id);
    const { data, error: e } = await supabase.rpc("conciliar_orden", { p_orden: o.id, p_conciliar: conciliar });
    setTrabajando(null);
    setDeshacer(null);
    if (e) {
      setError(faltaSQLConciliacion(e) ? "Falta correr en Supabase el SQL de la V139 (todo_v139_una_sola_vez.sql)." : e.message || "No se pudo guardar.");
      return;
    }
    setOrdenes((prev) =>
      prev.map((x) => (x.id === o.id ? { ...x, conciliada_en: data?.conciliada_en || null, conciliada_por_nombre: data?.conciliada_por_nombre || null } : x))
    );
    const num = o.no_orden_fisico ?? o.folio;
    avisar(conciliar ? `Orden ${num} conciliada. Pasó a "Conciliadas".` : `Orden ${num} volvió a "Por conciliar".`);
  }

  return (
    <>
      <div className="conc-pestanas" role="tablist">
        <button role="tab" aria-selected={pest === "por"} onClick={() => { setPest("por"); setCuantos(POR_PAGINA); }}>
          Por conciliar ({por.length.toLocaleString("es-DO")})
        </button>
        <button role="tab" aria-selected={pest === "hechas"} onClick={() => { setPest("hechas"); setCuantos(POR_PAGINA); }}>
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
          </select>
        )}
      </div>

      {error && <div className="error-box" style={{ marginBottom: 10 }}>{error}</div>}

      {!visibles.length && (
        <div className="empty">
          {q ? "Nada con esa búsqueda." : pest === "por" ? "No queda ninguna orden por conciliar." : "Todavía no se ha conciliado ninguna orden."}
        </div>
      )}

      {visibles.map((o) => {
        const num = o.no_orden_fisico ?? o.folio;
        const motivo = motivoNoConciliable(o);
        const codigos = codigosDeOrden(o);
        const equipo = [tipoEquipoLabel(o.tipo_equipo, o.tipo_equipo_otro), [o.equipo_marca_snapshot, o.equipo_modelo_snapshot].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(" · ");
        return (
          <div key={o.id} className={`card conc-orden${o.conciliada_en ? " conc-hecha" : ""}`}>
            <div className="conc-cabeza">
              <div className="conc-num">
                <span>Orden</span>
                <b>No. {num}</b>
              </div>
              <div className={`conc-fac${motivo ? " conc-fac-mal" : ""}`}>
                <span>Factura</span>
                <b>{String(o.factura || "").trim() || "Sin factura"}</b>
              </div>
            </div>

            <div className="conc-codigos">
              <span className="conc-etq">Códigos a cobrar</span>
              {codigos.length ? (
                codigos.map((c, i) => (
                  <div key={i} className="conc-codigo">
                    <b>{c.codigo}</b>
                    {c.descripcion && <span>{c.descripcion}</span>}
                  </div>
                ))
              ) : (
                <div className="conc-sin-codigos">Esta orden no tiene códigos a cobrar.</div>
              )}
            </div>

            <div className="conc-datos">
              {o.cliente_nombre_snapshot || "—"}
              {equipo ? ` · ${equipo}` : ""}
              {o.fecha_entrega_cliente ? ` · entregada el ${fechaCorta(o.fecha_entrega_cliente)}` : ""}
              {o.cotizacion && String(o.cotizacion).trim() !== String(o.factura || "").trim() ? ` · cotización ${o.cotizacion}` : ""}
            </div>

            {o.conciliada_en ? (
              <div className="conc-quien">
                Conciliada por {o.conciliada_por_nombre || "—"} el {fechaCorta(o.conciliada_en)}
              </div>
            ) : (
              motivo && <div className="conc-motivo">{motivo} No se puede conciliar hasta que tenga el No. de factura (se pone en la ficha, con "Ver orden").</div>
            )}

            <div className="conc-acciones">
              <Link href={`/app-clientes/ordenes/${o.id}`} className="btn btn-secondary">
                Ver orden
              </Link>
              {!soloVer &&
                (o.conciliada_en ? (
                  deshacer === o.id ? (
                    <>
                      <button className="btn btn-danger" disabled={trabajando === o.id} onClick={() => cambiar(o, false)}>
                        Sí, deshacer
                      </button>
                      <button className="btn btn-secondary" onClick={() => setDeshacer(null)}>
                        No
                      </button>
                    </>
                  ) : (
                    <button className="btn btn-secondary" disabled={faltaSQL} onClick={() => setDeshacer(o.id)}>
                      Deshacer
                    </button>
                  )
                ) : (
                  <button className="btn btn-primary" disabled={!!motivo || faltaSQL || trabajando === o.id} onClick={() => cambiar(o, true)}>
                    {trabajando === o.id ? "Conciliando…" : "Conciliar"}
                  </button>
                ))}
            </div>
          </div>
        );
      })}

      {lista.length > cuantos && (
        <button className="btn btn-secondary conc-mas" onClick={() => setCuantos((n) => n + POR_PAGINA)}>
          Ver más ({(lista.length - cuantos).toLocaleString("es-DO")})
        </button>
      )}

      {aviso && (
        <div className="conc-aviso" role="status">
          {aviso}
        </div>
      )}
    </>
  );
}
