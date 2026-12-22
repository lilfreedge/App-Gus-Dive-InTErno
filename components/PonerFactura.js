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
  const actual = String(factura || "").trim();
  const cot = String(cotizacion || "").trim();
  const esCot = !!actual && !!cot && actual.toUpperCase() === cot.toUpperCase();
  const etiqueta = !actual ? "Sin factura" : esCot || /^cot/i.test(actual) ? "Es la cotización" : "No es un No. de factura";

  async function guardar() {
    const nuevo = valor.trim();
    if (!facturaValida(nuevo, cotizacion)) {
      setError(motivoNoConciliable({ factura: nuevo, cotizacion }) || "Pon el No. de la factura de ADM.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      const entrada = {
        fecha: hoyISO(),
        tipo: "factura",
        texto: actual ? `Factura puesta: ${nuevo} (antes decía ${actual})` : `Factura puesta: ${nuevo}`,
        usuario: nombreUsuario || null,
      };
      await registrarCambio(supabase, {
        tabla: "ordenes_equipos",
        registroId: ordenId,
        accion: "editar",
        datosAnteriores: { factura: factura || null },
        datosNuevos: { factura: nuevo },
      });
      const { error: e } = await supabase
        .from("ordenes_equipos")
        .update({ factura: nuevo, bitacora_orden: [entrada, ...(Array.isArray(bitacora) ? bitacora : [])], updated_at: new Date().toISOString() })
        .eq("id", ordenId);
      if (e) throw e;
      setAbierto(false);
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
            }}
            placeholder="No. de la factura de ADM"
            aria-label="No. de factura"
            autoFocus
          />
          {error && <div className="error-msg">{error}</div>}
          <div className="poner-factura-btns">
            <button type="button" className="btn btn-secondary" onClick={() => setAbierto(false)} disabled={guardando}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={guardar} disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
