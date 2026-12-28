"use client";

import { useState } from "react";
import { IconEdit } from "@/components/icons";
import NombreUsuario from "@/components/NombreUsuario";
import { formatFecha } from "@/lib/format";

// V145 (maqueta V184, "sí"): notas en la conciliación ("permite que uno le
// pueda poner una nota"), en App Equipos de clientes (cada orden) y en App
// Interno (cada factura de llenados: "deja poner nota en las conciliaciones de
// App Interno también"). Se pueden poner varias; cada una queda con quién y
// cuándo. `guardar(texto)` devuelve { notas } o { error }.
export default function NotasConciliacion({ notas, puede, guardar, etiqueta = "" }) {
  const [abierta, setAbierta] = useState(false);
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const lista = Array.isArray(notas) ? notas : [];

  async function enviar() {
    const t = texto.trim();
    if (!t || guardando) return;
    setGuardando(true);
    setError("");
    const r = await guardar(t);
    setGuardando(false);
    if (r?.error) return setError(r.error);
    setTexto("");
    setAbierta(false);
  }

  return (
    <div className="conc-notas">
      {lista.map((n, i) => (
        <div key={i} className="conc-nota">
          <small>
            Nota · <NombreUsuario nombre={n.usuario} />
            {n.creado_en ? ` · ${formatFecha(n.creado_en)}` : ""}
          </small>
          {n.texto}
        </div>
      ))}
      {puede &&
        (abierta ? (
          <div className="conc-nota-form">
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe la nota…"
              aria-label="Nota"
              maxLength={1000}
              autoFocus
            />
            {error && <div className="error-msg">{error}</div>}
            <div className="conc-acciones">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={guardando}
                onClick={() => {
                  setAbierta(false);
                  setTexto("");
                  setError("");
                }}
              >
                Cancelar
              </button>
              <button type="button" className="btn btn-primary" disabled={!texto.trim() || guardando} onClick={enviar}>
                {guardando ? "Guardando…" : "Guardar nota"}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="conc-nota-add" onClick={() => setAbierta(true)}>
            <IconEdit size={15} /> {lista.length ? "Agregar otra nota" : "Agregar nota"}
            {etiqueta ? ` (${etiqueta})` : ""}
          </button>
        ))}
    </div>
  );
}
