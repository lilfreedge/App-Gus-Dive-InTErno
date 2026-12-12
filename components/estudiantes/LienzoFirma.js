"use client";

import { useEffect, useRef, useState } from "react";

// V122 (maqueta V138): firmar con el dedo o el mouse, dentro del app (la firma
// del instructor). Devuelve la imagen PNG con alListo(blob).
export default function LienzoFirma({ alListo, texto = "Usar esta firma" }) {
  const ref = useRef(null);
  const [hay, setHay] = useState(false);
  useEffect(() => {
    const c = ref.current;
    const ctx = c.getContext("2d");
    const escala = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * escala;
    c.height = c.offsetHeight * escala;
    ctx.scale(escala, escala);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1a2733";
    let dibujando = false;
    const pos = (e) => {
      const r = c.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return [t.clientX - r.left, t.clientY - r.top];
    };
    const ini = (e) => {
      e.preventDefault();
      dibujando = true;
      ctx.beginPath();
      ctx.moveTo(...pos(e));
    };
    const mover = (e) => {
      if (!dibujando) return;
      e.preventDefault();
      ctx.lineTo(...pos(e));
      ctx.stroke();
      setHay(true);
    };
    const fin = () => (dibujando = false);
    c.addEventListener("mousedown", ini);
    c.addEventListener("mousemove", mover);
    window.addEventListener("mouseup", fin);
    c.addEventListener("touchstart", ini, { passive: false });
    c.addEventListener("touchmove", mover, { passive: false });
    c.addEventListener("touchend", fin);
    return () => {
      c.removeEventListener("mousedown", ini);
      c.removeEventListener("mousemove", mover);
      window.removeEventListener("mouseup", fin);
      c.removeEventListener("touchstart", ini);
      c.removeEventListener("touchmove", mover);
      c.removeEventListener("touchend", fin);
    };
  }, []);
  const borrar = () => {
    const c = ref.current;
    c.getContext("2d").clearRect(0, 0, c.width, c.height);
    setHay(false);
  };
  return (
    <div>
      <canvas ref={ref} className="ce-lienzo-firma" />
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        <button type="button" className="btn secondary vj-mini" disabled={!hay} onClick={borrar}>
          Borrar
        </button>
        <button type="button" className="btn btn-primary vj-mini" disabled={!hay} onClick={() => ref.current.toBlob((b) => b && alListo(b), "image/png")}>
          {texto}
        </button>
      </div>
    </div>
  );
}
