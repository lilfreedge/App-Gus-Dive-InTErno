"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// V150 (foto del 28-dic: "sale un signo de interrogación cuando le pongo el
// cursor arriba"; maqueta V190, pestaña 3, "2. sí, a eso me refería"): el aviso
// rojo "+N" con su mensaje en una burbuja que sale de una vez al poner el cursor
// encima. La burbuja va pegada al body porque el menú de arriba (.topnav) corta lo
// que se sale. En el celular no hay cursor: al tocar, entra a la pantalla.
export default function AvisoPendientes({ n, texto, className = "" }) {
  const ref = useRef(null);
  const globo = useRef(null);
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!abierto || !ref.current || !globo.current) return;
    const g = globo.current;
    g.style.left = "0px";
    g.style.top = "0px";
    const a = ref.current.getBoundingClientRect();
    const b = g.getBoundingClientRect();
    // El tamaño de letra de Mi Perfil es un zoom del body: k pasa de lo que mide
    // el navegador a los px de la burbuja.
    const k = b.width / g.offsetWidth || 1;
    const ancho = window.innerWidth;
    const margen = 8;
    const centro = a.left + a.width / 2;
    const izq = Math.max(margen, Math.min(centro - b.width / 2, ancho - b.width - margen));
    setPos({ left: (izq - b.left) / k, top: (a.bottom + 9 - b.top) / k, punta: (centro - izq) / k });
  }, [abierto, texto]);

  useEffect(() => {
    if (!abierto) return;
    const cerrar = () => setAbierto(false);
    window.addEventListener("scroll", cerrar, true);
    window.addEventListener("resize", cerrar);
    return () => {
      window.removeEventListener("scroll", cerrar, true);
      window.removeEventListener("resize", cerrar);
    };
  }, [abierto]);

  if (!(n > 0)) return null;
  return (
    <span
      ref={ref}
      className={`nav-aviso${className ? ` ${className}` : ""}`}
      role="img"
      aria-label={texto}
      title=""
      onPointerEnter={(e) => {
        if (e.pointerType === "touch") return;
        setPos(null);
        setAbierto(true);
      }}
      onPointerLeave={() => setAbierto(false)}
      onPointerDown={() => setAbierto(false)}
    >
      +{n > 99 ? "99" : n}
      {abierto &&
        createPortal(
          <span
            ref={globo}
            className="aviso-globo"
            aria-hidden="true"
            style={pos ? { left: pos.left, top: pos.top, "--punta": `${pos.punta}px` } : { left: 0, top: 0, visibility: "hidden" }}
          >
            {texto}
          </span>,
          document.body
        )}
    </span>
  );
}
