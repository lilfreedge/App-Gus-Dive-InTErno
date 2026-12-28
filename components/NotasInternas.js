"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { IconLock } from "@/components/icons";
import NombreUsuario from "@/components/NombreUsuario";
import { formatFecha } from "@/lib/format";

// V50 -- Notas internas de una orden (nota "App Gus interno": "me gustaría
// tener algún lado para poder escribir cosas como notas internas... algo como
// 'lo dejé conectado a un tanque al lado del escritorio'"). Son distintas de
// la "Nota" del Seguimiento ("son cosas distintas, este... es solo para
// casos internos"). Cualquiera que vea la orden las ve y escribe, también el
// técnico ("si. Cualquiera puede"). El cliente nunca las ve. Tabla
// ordenes_notas_internas (migration_75.sql); si todavía no existe, no sale.
// V125 (maqueta V162): `verLeidas` = el Titular; solo él ve "Leída por".
export default function NotasInternas({ ordenId, nombre = "", puedeQuitarTodas = false, verLeidas = false }) {
  const supabase = createClient();
  const [notas, setNotas] = useState(null);
  const [yoId, setYoId] = useState(null);
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [quitando, setQuitando] = useState(null);
  const [error, setError] = useState("");
  // V122 (maqueta V139, "1. A"): quién leyó cada nota. Al abrir la orden, las
  // notas de los demás quedan leídas por mí. `nuevas`: las que no había leído
  // antes de abrir. V125 (maqueta V162, "2. sí, quítalo"): al que la escribió
  // ya no le llega "Fulano leyó tu nota"; la lectura queda en la bitácora.
  const [leidas, setLeidas] = useState([]);
  const [nuevas, setNuevas] = useState([]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [{ data: u }, { data, error: e }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from("ordenes_notas_internas").select("*").eq("orden_id", ordenId).order("creado_en", { ascending: false }),
      ]);
      if (!vivo) return;
      const yo = u?.user?.id || null;
      setYoId(yo);
      setNotas(e ? false : data || []);
      if (e || !data?.length || !yo) return;
      // Sin migration_111, no hay "leída por" (todo lo demás sigue igual).
      const { data: ls, error: eL } = await supabase.from("ordenes_notas_leidas").select("*").in("nota_id", data.map((n) => n.id));
      if (!vivo || eL) return;
      const yaLeidas = new Set((ls || []).filter((x) => x.user_id === yo).map((x) => x.nota_id));
      const porLeer = data.filter((n) => n.user_id && n.user_id !== yo && !yaLeidas.has(n.id));
      setLeidas(ls || []);
      setNuevas(porLeer.map((n) => n.id));
      if (porLeer.length) {
        const fila = porLeer.map((n) => ({ nota_id: n.id, user_id: yo, nombre: nombre || "" }));
        const { data: hechas, error: eI } = await supabase.from("ordenes_notas_leidas").upsert(fila, { onConflict: "nota_id,user_id", ignoreDuplicates: true }).select();
        if (!eI && hechas?.length) {
          if (vivo) setLeidas((x) => [...x, ...hechas]);
        }
      }
    })();
    return () => {
      vivo = false;
    };
  }, [ordenId]);

  if (notas === false || notas === null) return null;

  async function agregar() {
    const t = texto.trim();
    if (!t || guardando) return;
    setGuardando(true);
    setError("");
    const { data, error: e } = await supabase
      .from("ordenes_notas_internas")
      .insert({ orden_id: ordenId, user_id: yoId, nombre: nombre || "", texto: t })
      .select()
      .single();
    setGuardando(false);
    if (e) return setError("No se pudo guardar la nota. Intenta de nuevo.");
    setNotas([data, ...notas]);
    setTexto("");
    // V122: les llega a los demás a la campanita (y como aviso arriba).
    fetch("/api/app-clientes/nota-aviso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nueva: data.id }) }).catch(() => {});
  }

  async function quitar(id) {
    const { error: e } = await supabase.from("ordenes_notas_internas").delete().eq("id", id);
    if (e) return setError("No se pudo quitar la nota.");
    setNotas(notas.filter((n) => n.id !== id));
    setQuitando(null);
  }

  return (
    <div className="notas-int">
      <div className="notas-int-t">
        <IconLock size={14} /> Notas internas · no las ve el cliente
      </div>
      {notas.map((n) => {
        const quienes = verLeidas ? leidas.filter((x) => x.nota_id === n.id && x.user_id !== n.user_id && x.user_id !== yoId) : [];
        const nueva = nuevas.includes(n.id);
        return (
        <div key={n.id} className={`nota-i${nueva ? " nota-i-nueva" : ""}`}>
          <div className="nota-i-meta">
            <span>
              <NombreUsuario nombre={n.nombre} /> · {formatFecha(n.creado_en)}
              {nueva && <span className="nota-i-badge">Nueva</span>}
            </span>
            {(n.user_id === yoId || puedeQuitarTodas) &&
              (quitando === n.id ? (
                <span>
                  ¿Quitarla?{" "}
                  <button type="button" onClick={() => quitar(n.id)}>
                    Sí
                  </button>{" "}
                  <button type="button" style={{ color: "var(--texto-suave)" }} onClick={() => setQuitando(null)}>
                    No
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setQuitando(n.id)}>
                  Quitar
                </button>
              ))}
          </div>
          {n.texto}
          {/* V122: quién la leyó. V125: solo lo ve el Titular, y sin contarse a sí mismo. */}
          {quienes.length > 0 && (
            <div className="nota-i-leida">
              Leída por {quienes.map((x) => x.nombre || "alguien").join(", ")}
              {quienes.length === 1 ? ` · ${formatFecha(quienes[0].leida_en)}` : ""}
            </div>
          )}
        </div>
        );
      })}
      <div className="nota-add">
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), agregar())}
          placeholder="Escribe una nota interna…"
        />
        <button type="button" className="btn btn-primary" disabled={!texto.trim() || guardando} onClick={agregar}>
          {guardando ? "Guardando…" : "Agregar"}
        </button>
      </div>
      {error && <div className="error-msg">⚠ {error}</div>}
    </div>
  );
}
