"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registrarCambio } from "@/lib/audit-client";
import { hoyISO } from "@/lib/fechas";
import { facturaValida, motivoNoConciliable } from "@/lib/conciliacion";

// V140 (maqueta V182, "2 y 3. la 1 no"): en la ficha de una orden entregada
// cuya factura es el No. de la cotización (o no es un No. de factura), dice al
// lado qué pasa y deja ponerle el No. de factura. Lo puede quien puede cerrar
// órdenes (la base ya exige "Cerrar orden" para cambiar la factura: trigger
// proteger_cierre_orden). Queda en la bitácora de la orden.
export default function PonerFactura({ ordenId, factura, cotizacion, bitacora, puede, nombreUsuario }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  // V146 (maqueta V183, pestaña 1, "ok"): si el número que se escribe es el
  // mismo de la cotización, pregunta "¿Es la factura?" (p. ej. la 02198, con
  // "Fact. 2111" en los dos). Con "Sí" pasa a ser la factura y la cotización
  // queda vacía; todo queda en la bitácora.
  const [preguntar, setPreguntar] = useState(false);
  const actual = String(factura || "").trim();
  const cot = String(cotizacion || "").trim();
  const esCot = !!actual && !!cot && actual.toUpperCase() === cot.toUpperCase();
  const etiqueta = !actual ? "Sin factura" : esCot || /^cot/i.test(actual) ? "Es la cotización" : "No es un No. de factura";

  async function guardar(esLaCotizacion = false) {
    // Con "Sí, es la factura" se guarda tal como estaba escrita la cotización.
    const nuevo = esLaCotizacion ? cot : valor.trim();
    const igualACot = !!nuevo && !!cot && nuevo.toUpperCase() === cot.toUpperCase();
    if (igualACot && !esLaCotizacion && facturaValida(nuevo, "")) {
      setError("");
      setPreguntar(true);
      return;
    }
    if (!esLaCotizacion && !facturaValida(nuevo, cotizacion)) {
      setError(motivoNoConciliable({ factura: nuevo, cotizacion }) || "Pon el No. de la factura de ADM.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      const entrada = {
        fecha: hoyISO(),
        tipo: "factura",
        texto: esLaCotizacion
          ? `Factura puesta: ${nuevo} (estaba guardado como cotización; la cotización quedó vacía)`
          : actual
          ? `Factura puesta: ${nuevo} (antes decía ${actual})`
          : `Factura puesta: ${nuevo}`,
        usuario: nombreUsuario || null,
      };
      const cambios = esLaCotizacion ? { factura: nuevo, cotizacion: null } : { factura: nuevo };
      await registrarCambio(supabase, {
        tabla: "ordenes_equipos",
        registroId: ordenId,
        accion: "editar",
        datosAnteriores: esLaCotizacion ? { factura: factura || null, cotizacion: cotizacion || null } : { factura: factura || null },
        datosNuevos: cambios,
      });
      const { error: e } = await supabase
        .from("ordenes_equipos")
        .update({ ...cambios, bitacora_orden: [entrada, ...(Array.isArray(bitacora) ? bitacora : [])], updated_at: new Date().toISOString() })
        .eq("id", ordenId);
      if (e) throw e;
      setAbierto(false);
      setPreguntar(false);
      router.refresh();
    } catch (e) {
      setError(/cerrar la orden/i.test(e?.message || "") ? "No tienes permiso para cambiar la factura (eso le toca a quien cierra las órdenes)." : "No se pudo guardar. Vuelve a intentar.");
    }
    setGuardando(false);
  }

  return (
    <div>
      <span>{actual || "—"}</span>
      <span className="poner-factura-chip">{etiqueta}</span>
      {puede && !abierto && (
        <div>
          <button type="button" className="link-btn poner-factura-link" onClick={() => setAbierto(true)}>
            Poner No. de factura
          </button>
        </div>
      )}
      {abierto && (
        <div className="poner-factura-form">
          <input
            type="text"
            value={valor}
            onChange={(e) => {
              setValor(e.target.value);
              setError("");
              setPreguntar(false);
            }}
            placeholder="No. de la factura de ADM"
            aria-label="No. de factura"
            autoFocus
          />
          {error && <div className="error-msg">{error}</div>}
          {preguntar ? (
            <div className="poner-factura-pregunta">
              <b>
                {valor.trim()} está guardado como cotización. ¿Es la factura?
              </b>
              <div className="poner-factura-btns">
                <button type="button" className="btn btn-primary" onClick={() => guardar(true)} disabled={guardando}>
                  {guardando ? "Guardando…" : "Sí, es la factura"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={guardando}
                  onClick={() => {
                    setPreguntar(false);
                    setError("Pon el No. de la factura de ADM.");
                  }}
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            <div className="poner-factura-btns">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setAbierto(false);
                  setPreguntar(false);
                }}
                disabled={guardando}
              >
                Cancelar
              </button>
              <button type="button" className="btn btn-primary" onClick={() => guardar(false)} disabled={guardando}>
                {guardando ? "Guardando…" : "Guardar"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
