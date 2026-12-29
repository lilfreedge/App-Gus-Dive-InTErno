"use client";

import { useState } from "react";
import MesAnioSelector, { mesAnioCompleto } from "@/components/MesAnioSelector";
import { MATERIALES, TAMANOS, GASES, FABRICANTES, armarDescripcion } from "@/lib/tanques";

// V133 (maqueta V174): Material, Tamaño y Gas (y Nota) arman la descripción
// del tanque. Se usa en Nuevo tanque y en Editar tanque.
// `valor` = { material, tamano, gas, nota }; `descripcionAntes` = la
// descripción guardada hoy (para avisar si cambia al guardar).
// V152 (nota "App Gus interno" del 29-dic, foto de Editar tanque: "las cosas que le
// hagan falta al tanque, que tengan un color como rojo sutil, para uno visualmente
// poder identificar"): con `marcar`, lo que está vacío sale en rojo suave.
export const claseFalta = (marcar, vacio) => (marcar && vacio ? "tanque-falta" : undefined);

export function CamposDescripcionTanque({ valor, onChange, descripcionAntes = "", marcar = false }) {
  const v = valor || {};
  const poner = (campo, dato) => onChange({ ...v, [campo]: dato });
  const armada = armarDescripcion(v);
  const antes = String(descripcionAntes || "").trim();
  // Si un tanque viejo tiene un tamaño que no está en la lista, igual sale.
  const tamanos = v.tamano && !TAMANOS.includes(v.tamano) ? [...TAMANOS, v.tamano] : TAMANOS;

  return (
    <>
      <div className="tanque-desc-grid">
        <div className={claseFalta(marcar, !v.material)}>
          <label htmlFor="material">Material</label>
          <select id="material" value={v.material || ""} onChange={(e) => poner("material", e.target.value)}>
            <option value="">Escoge</option>
            {MATERIALES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className={claseFalta(marcar, !v.tamano)}>
          <label htmlFor="tamano">Tamaño</label>
          <select id="tamano" value={v.tamano || ""} onChange={(e) => poner("tamano", e.target.value)}>
            <option value="">Escoge</option>
            {tamanos.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className={claseFalta(marcar, !v.gas)}>
          <label htmlFor="gas">Gas</label>
          <select id="gas" value={v.gas || ""} onChange={(e) => poner("gas", e.target.value)}>
            <option value="">Escoge</option>
            {GASES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      <label htmlFor="nota">Nota (opcional)</label>
      <input
        id="nota"
        type="text"
        value={v.nota || ""}
        onChange={(e) => poner("nota", e.target.value)}
        placeholder="Ej: color del tanque"
      />

      <label>Descripción</label>
      <div className="tanque-desc-armada">
        {armada || antes || <span style={{ color: "var(--texto-suave)", fontWeight: 400 }}>Se arma sola con el material, el tamaño y el gas.</span>}
      </div>
      {antes && armada && antes !== armada && (
        <div className="hint-text">Hoy dice "{antes}". Al guardar queda como arriba.</div>
      )}
      {antes && !armada && (
        <div className="hint-text">Se queda así hasta que escojas el material, el tamaño o el gas.</div>
      )}
    </>
  );
}

// Fabricante (de la lista, u "Otro" escrito a mano) y fecha de fabricación
// (mes y año, "aaaa-mm"). Van debajo del número de serie.
export function CamposFabricacionTanque({ fabricante, onFabricante, fecha, onFecha, marcar = false }) {
  const [otro, setOtro] = useState(!!fabricante && !FABRICANTES.includes(fabricante));

  return (
    <>
      <div className={claseFalta(marcar, !String(fabricante || "").trim())}>
      <label htmlFor="fabricante">Fabricante</label>
      <select
        id="fabricante"
        value={otro ? "Otro" : fabricante || ""}
        onChange={(e) => {
          const val = e.target.value;
          if (val === "Otro") {
            setOtro(true);
            onFabricante("");
          } else {
            setOtro(false);
            onFabricante(val);
          }
        }}
      >
        <option value="">Escoge</option>
        {FABRICANTES.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
        <option value="Otro">Otro</option>
      </select>
      {otro && (
        <input
          id="fabricante_otro"
          type="text"
          value={fabricante || ""}
          onChange={(e) => onFabricante(e.target.value)}
          placeholder="Escribe el fabricante"
          style={{ marginTop: 6 }}
          aria-label="Fabricante"
        />
      )}
      </div>

      <div className={claseFalta(marcar, !mesAnioCompleto(fecha))}>
      <label htmlFor="fecha_fabricacion">Fecha de fabricación</label>
      <MesAnioSelector
        id="fecha_fabricacion"
        valor={fecha}
        onChange={onFecha}
        anioActual={new Date().getFullYear()}
        aniosAtras={40}
      />
      </div>
      <div className="hint-text">Mes y año, como sale grabado en el cuello del tanque.</div>
    </>
  );
}
