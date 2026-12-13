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

function PorCliente({ clientes }) {
  if (!clientes.length) return <div className="card"><div className="empty">No hay órdenes abiertas.</div></div>;
  return (
    <div>
      {clientes.map((c) => {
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
