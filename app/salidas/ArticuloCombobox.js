"use client";

import { useEffect, useRef, useState } from "react";

// Combobox con autocompletado contra el catálogo activo. Solo permite
// seleccionar un artículo que exista en el catálogo (no admite texto libre):
// si el usuario escribe algo que no coincide con ninguna selección válida,
// `articuloId` se queda vacío y el formulario que lo usa debe bloquear el
// envío mostrando el error correspondiente.
const paraBuscar = (t) =>
  String(t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u201c\u201d\u2033\u02ba\u00ab\u00bb'\u2018\u2019\u2032]/g, '"')
    .replace(/\s+/g, " ")
    .trim();

export default function ArticuloCombobox({ articulos, articuloId, onChange, hasError }) {
  const seleccionado = articulos.find((a) => a.id === articuloId);
  const [texto, setTexto] = useState(seleccionado?.nombre || "");
  const [abierto, setAbierto] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    function onClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setAbierto(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // V127 (tienda: buscar también por la descripción): todas las palabras,
  // en el código o en la descripción, sin tildes ni comillas.
  const palabras = paraBuscar(texto).split(" ").filter(Boolean);
  const filtrados = !palabras.length
    ? articulos
    : articulos.filter((a) => {
        const t = paraBuscar(`${a.nombre || ""} ${a.descripcion || ""}`);
        return palabras.every((p) => t.includes(p));
      });

  function elegir(a) {
    setTexto(a.nombre);
    onChange(a.id);
    setAbierto(false);
  }

  function onInputChange(v) {
    setTexto(v);
    setAbierto(true);
    // Si lo que hay escrito ya no coincide exactamente con el artículo
    // seleccionado, se invalida la selección hasta que elijan de la lista.
    const coincideExacto = articulos.find(
      (a) => a.nombre.toLowerCase() === v.trim().toLowerCase()
    );
    onChange(coincideExacto ? coincideExacto.id : "");
  }

  return (
    <div className={"autocomplete-wrap" + (hasError ? " field-error" : "")} ref={wrapRef}>
      <input
        type="text"
        placeholder="Escribe para buscar por código o nombre..."
        value={texto}
        onChange={(e) => onInputChange(e.target.value)}
        onFocus={() => setAbierto(true)}
        autoComplete="off"
      />
      {abierto && filtrados.length > 0 && (
        <div className="autocomplete-list">
          {filtrados.map((a) => (
            <div key={a.id} onMouseDown={() => elegir(a)}>
              {a.nombre}
              {a.descripcion && <span className="autocomplete-desc"> · {a.descripcion}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
