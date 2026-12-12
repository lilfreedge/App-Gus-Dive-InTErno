"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

// V122 (maqueta V139, "2", "te marqué: probamos con todo ahora y luego vemos
// qué quitamos o agregamos"): aviso arriba de la pantalla en App Equipos de
// clientes cuando pasa algo nuevo: orden para entregar, orden registrada,
// nota interna, respuesta de un Hold, te asignaron una orden, le hace falta
// llenado. Pregunta cada minuto (y al volver a la pestaña) y avisa solo lo
// que este navegador no ha visto. La primera vez solo guarda lo que hay,
// sin avisar. Cada aviso se quita solo a los 15 segundos o con la ✕.
const CLAVE = "gus-novedades-clientes";
const MAX_VISTOS = 800;

function leer(yo) {
  try {
    const x = JSON.parse(localStorage.getItem(`${CLAVE}:${yo}`) || "null");
    return Array.isArray(x) ? x : null;
  } catch {
    return null;
  }
}
function guardar(yo, lista) {
  try {
    localStorage.setItem(`${CLAVE}:${yo}`, JSON.stringify(lista.slice(-MAX_VISTOS)));
  } catch {
    // sin almacenamiento: simplemente no avisa de nuevo
  }
}

export default function NovedadesClientes() {
  const [avisos, setAvisos] = useState([]);
  const vistos = useRef(null);
  const yoRef = useRef(null);

  useEffect(() => {
    let vivo = true;
    async function mirar() {
      if (document.visibilityState === "hidden") return;
      try {
        const r = await fetch("/api/app-clientes/novedades", { cache: "no-store" });
        if (!r.ok) return;
        const { yo, items } = await r.json();
        if (!vivo || !yo) return;
        yoRef.current = yo;
        if (!vistos.current) vistos.current = leer(yo);
        if (!vistos.current) {
          // Primera vez en este navegador: se guarda todo sin avisar.
          vistos.current = items.map((i) => i.k);
          guardar(yo, vistos.current);
          return;
        }
        const ya = new Set(vistos.current);
        const nuevos = items.filter((i) => !ya.has(i.k));
        if (!nuevos.length) return;
        vistos.current = [...vistos.current, ...nuevos.map((i) => i.k)];
        guardar(yo, vistos.current);
        setAvisos((a) => [...nuevos.map((i) => ({ ...i, en: Date.now() })), ...a].slice(0, 4));
      } catch {
        // sin internet: se intenta en el próximo minuto
      }
    }
    mirar();
    const t = setInterval(mirar, 60000);
    const alVolver = () => document.visibilityState === "visible" && mirar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);

  // Cada aviso se va solo a los 15 segundos.
  useEffect(() => {
    if (!avisos.length) return;
    const t = setTimeout(() => setAvisos((a) => a.filter((x) => Date.now() - x.en < 15000)), 15500);
    return () => clearTimeout(t);
  }, [avisos]);

  if (!avisos.length) return null;
  const quitar = (k) => setAvisos((a) => a.filter((x) => x.k !== k));
  return (
    <div className="novedades" role="status" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.k} className="novedad">
          <span style={{ minWidth: 0 }}>
            <b>{a.t}</b>
            <small>{a.x}</small>
          </span>
          <Link href={a.url} className="ver" onClick={() => quitar(a.k)}>
            Ver
          </Link>
          <button type="button" className="x" aria-label="Cerrar" onClick={() => quitar(a.k)}>
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
