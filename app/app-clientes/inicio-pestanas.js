"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// V125 (maquetas V162–V164, "1. B" y color "1"): el Inicio con dos pestañas.
// "Por estado" es el Inicio de siempre (llega como children, armado en el
// servidor). "Por cliente" junta las órdenes abiertas de cada cliente en un
// cuadro, con dónde está cada una. La pestaña escogida se recuerda mientras
// la pestaña del navegador siga abierta (para volver de una orden y seguir ahí).
const CLAVE = "inicio-clientes-vista";

export default function InicioPestanas({ clientes = [], arriba = null, children }) {
  const [vista, setVista] = useState("estado");
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CLAVE) === "cliente") setVista("cliente");
    } catch {}
  }, []);
  function cambiar(v) {
    setVista(v);
    try {
      sessionStorage.setItem(CLAVE, v);
    } catch {}
  }
  return (
    <>
      <div className="ini-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={vista === "estado"} className={`ini-tab${vista === "estado" ? " on" : ""}`} onClick={() => cambiar("estado")}>
          Por estado
        </button>
        <button type="button" role="tab" aria-selected={vista === "cliente"} className={`ini-tab${vista === "cliente" ? " on" : ""}`} onClick={() => cambiar("cliente")}>
          Por cliente
        </button>
      </div>
      {arriba}
      {vista === "estado" ? children : <PorCliente clientes={clientes} />}
    </>
  );
}

// V130 (maqueta V165, "3. Orden alfabético (A-Z), Número de orden"): cómo se
// ordenan los clientes. Por número de orden (el más bajo de cada cliente, o
// sea el que más lleva en la tienda) o por nombre. Se recuerda la elección.
const CLAVE_ORDEN = "inicio-clientes-orden";
const numeroDe = (o) => Number(String(o.no ?? "").replace(/\D/g, "")) || 0;

function PorCliente({ clientes }) {
  const [orden, setOrden] = useState("numero");
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CLAVE_ORDEN) === "az") setOrden("az");
    } catch {}
  }, []);
  function cambiarOrden(v) {
    setOrden(v);
    try {
      sessionStorage.setItem(CLAVE_ORDEN, v);
    } catch {}
  }
  if (!clientes.length) return <div className="card"><div className="empty">No hay órdenes abiertas.</div></div>;
  const lista =
    orden === "az"
      ? [...clientes].sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"))
      : [...clientes].sort((a, b) => Math.min(...a.ordenes.map(numeroDe)) - Math.min(...b.ordenes.map(numeroDe)));
  return (
    <div>
      <div className="ini-orden">
        <label htmlFor="ini-orden">Ordenar:</label>
        <select id="ini-orden" value={orden} onChange={(e) => cambiarOrden(e.target.value)}>
          <option value="numero">Número de orden</option>
          <option value="az">Orden alfabético (A-Z)</option>
        </select>
      </div>
      {lista.map((c) => {
        const n = c.ordenes.length;
        const listas = c.ordenes.filter((o) => o.lista).length;
        return (
          <div key={c.clave} className="ini-cli">
            <div className="ini-cli-t">
              <b>{c.nombre || "Sin nombre"}</b>
              <small>{n > 1 ? `${n} abiertas · ${listas} de ${n} ${listas === 1 ? "lista" : "listas"}` : "1 abierta"}</small>
            </div>
            {c.ordenes.map((o) => (
              <Link key={o.id} href={`/app-clientes/ordenes/${o.id}?desde=inicio`} className="ini-cli-o">
                <b>{o.no}</b>
                <span>
                  {o.equipo}
                  {o.detalle ? ` · ${o.detalle}` : ""}
                </span>
                <span className={`ini-est ${o.clase}`}>{o.estado}</span>
              </Link>
            ))}
          </div>
        );
      })}
    </div>
  );
}
