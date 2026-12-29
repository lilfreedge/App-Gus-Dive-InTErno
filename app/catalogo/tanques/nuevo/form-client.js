"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { proximaInspeccion, finDeMesMasMeses, MESES_INSPECCION_TANQUE, MESES_HIDROSTATICA } from "@/lib/fechas";
import ConInfo from "@/components/ConInfo";
import MesAnioSelector, { mesAnioCompleto } from "@/components/MesAnioSelector";
import { CamposDescripcionTanque, CamposFabricacionTanque } from "@/components/CamposTanque";
import { armarDescripcion, faltaColumnaTanque } from "@/lib/tanques";

const DESC_VACIA = { material: "", tamano: "", gas: "", nota: "" };

function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}

// V33: `anterior` -- tanque rechazado en PH cuyo código se usa en este
// tanque nuevo (ver page.js). El código viene fijo, la serie es obligatoria
// y al guardar se abre la ficha del tanque nuevo.
export default function NuevoTanqueForm({ anterior = null }) {
  const router = useRouter();
  const supabase = createClient();
  const [codigo, setCodigo] = useState(anterior?.codigo || "");
  // V133 (maqueta V174): la descripción se arma con material, tamaño y gas.
  const [desc, setDesc] = useState(DESC_VACIA);
  const [serie, setSerie] = useState("");
  const [fabricante, setFabricante] = useState("");
  const [fechaFab, setFechaFab] = useState("");
  // Para volver a montar los campos (y su "Otro") después de guardar.
  const [vuelta, setVuelta] = useState(0);
  // V31: inspección visual e hidrostática solo con mes y año ("aaaa-mm").
  const [ultimaInspeccion, setUltimaInspeccion] = useState("");
  const [ultimaHidro, setUltimaHidro] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [guardado, setGuardado] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const codigoLimpio = codigo.trim();
    const descripcionLimpia = armarDescripcion(desc);
    const serieLimpia = serie.trim();

    if (!codigoLimpio) return;
    if (anterior && !serieLimpia) return setError("Pon el número de serie del tanque nuevo.");
    if (fechaFab && !mesAnioCompleto(fechaFab)) {
      return setError("Elige el mes y el año de la fecha de fabricación, o deja los dos vacíos.");
    }

    // Ítem 3 (backlog 22-sep-2026): si se indica la última inspección visual,
    // la próxima se calcula desde esa fecha; si se deja vacío, se usa hoy
    // como base -- así el tanque ya arranca con su fecha de vencimiento
    // correcta en vez de esperar a que se registre una inspección desde la app.
    //
    // V31: solo mes y año. La próxima vence el último día de ese mes + 12
    // meses (inspección) o + 5 años (hidrostática, igual que el trigger de
    // migration_54.sql). Hidrostática vacía = queda "sin prueba registrada".
    if (ultimaInspeccion && !mesAnioCompleto(ultimaInspeccion)) {
      return setError("Elige el mes y el año de la última inspección visual, o deja los dos vacíos.");
    }
    if (ultimaHidro && !mesAnioCompleto(ultimaHidro)) {
      return setError("Elige el mes y el año de la última prueba hidrostática, o deja los dos vacíos.");
    }
    // V32: inspección cada 2 años (24 meses) para nuestros tanques.
    const proxInspeccion = ultimaInspeccion
      ? finDeMesMasMeses(ultimaInspeccion, MESES_INSPECCION_TANQUE)
      : proximaInspeccion(hoyISO());
    const proxHidro = ultimaHidro ? finDeMesMasMeses(ultimaHidro, MESES_HIDROSTATICA) : null;

    setLoading(true);
    const base = {
      codigo: codigoLimpio,
      descripcion: descripcionLimpia || null,
      serie: serieLimpia || null,
      proxima_inspeccion: proxInspeccion,
      proxima_hidrostatica: proxHidro,
    };
    // V133: columnas nuevas (migration_121).
    const nuevos = {
      material: desc.material || null,
      tamano: desc.tamano || null,
      gas: desc.gas || null,
      nota: (desc.nota || "").trim() || null,
      fabricante: fabricante.trim() || null,
      fecha_fabricacion: fechaFab ? `${fechaFab}-01` : null,
    };
    let { data: creado, error } = await supabase
      .from("tanques_alquiler")
      .insert({ ...base, ...nuevos })
      .select("id")
      .single();
    // Sin el SQL de la V133: se guarda lo de siempre (con la descripción ya armada).
    let sinColumnas = false;
    if (error && faltaColumnaTanque(error)) {
      sinColumnas = true;
      ({ data: creado, error } = await supabase.from("tanques_alquiler").insert(base).select("id").single());
    }
    setLoading(false);

    if (error) {
      if (error.message.toLowerCase().includes("duplicate")) {
        setError("Ya hay un tanque ACTIVO con ese código. (Un código solo se puede repetir si el otro tanque está inactivo.)");
      } else {
        setError("No se pudo agregar. Intenta de nuevo.");
      }
      return;
    }

    if (sinColumnas && (nuevos.fabricante || nuevos.fecha_fabricacion)) {
      setError("Se guardó el tanque, pero sin el fabricante ni la fecha de fabricación: falta correr el SQL de la V133 en Supabase.");
    }

    if (anterior && creado?.id) {
      router.push(`/catalogo/tanques/${creado.id}`);
      router.refresh();
      return;
    }

    setCodigo("");
    setDesc(DESC_VACIA);
    setSerie("");
    setFabricante("");
    setFechaFab("");
    setVuelta((n) => n + 1);
    setUltimaInspeccion("");
    setUltimaHidro("");
    setGuardado(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="card">
      <label htmlFor="codigo" style={{ marginTop: 0 }}>
        Código <span className="req">*</span>
      </label>
      <input
        id="codigo"
        type="text"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value)}
        placeholder="Ej: TQ-014"
        disabled={!!anterior}
        style={anterior ? { opacity: 0.7 } : undefined}
      />
      {anterior && (
        <div className="hint-text">
          Viene del tanque rechazado en prueba hidrostática. El {anterior.codigo} viejo se queda inactivo con su historial.
        </div>
      )}

      <CamposDescripcionTanque valor={desc} onChange={setDesc} />

      <label htmlFor="serie">
        Número de serie {anterior && <span className="req">*</span>}
      </label>
      <input
        id="serie"
        type="text"
        value={serie}
        onChange={(e) => setSerie(e.target.value)}
        placeholder="Ej: AL80-2024-00123"
      />

      <CamposFabricacionTanque
        key={vuelta}
        fabricante={fabricante}
        onFabricante={setFabricante}
        fecha={fechaFab}
        onFecha={setFechaFab}
      />

      {/* V152 (nota del 29-dic): primero la hidrostática y después la inspección visual. */}
      <ConInfo style={{ margin: "14px 0 6px" }} texto="Opcional. La próxima vence al final de ese mes, 5 años después.">
        <label htmlFor="ultima_hidro" style={{ margin: 0 }}>Última prueba hidrostática</label>
      </ConInfo>
      <MesAnioSelector
        id="ultima_hidro"
        valor={ultimaHidro}
        onChange={setUltimaHidro}
        anioActual={new Date().getFullYear()}
      />
      {anterior && <div className="hint-text">Del tanque nuevo, no del viejo. La próxima se calcula sola.</div>}

      <ConInfo style={{ margin: "14px 0 6px" }} texto="Opcional. Si la dejas vacía, la próxima inspección se calcula desde hoy. Vence al final del mes, 2 años después.">
        <label htmlFor="ultima_inspeccion" style={{ margin: 0 }}>Última inspección visual</label>
      </ConInfo>
      <MesAnioSelector
        id="ultima_inspeccion"
        valor={ultimaInspeccion}
        onChange={setUltimaInspeccion}
        anioActual={new Date().getFullYear()}
        aniosAtras={10}
      />

      {error && <div className="error-box">{error}</div>}
      <button className="btn btn-primary" style={{ marginTop: 20 }} type="submit" disabled={loading}>
        {loading ? "Guardando..." : anterior ? "Guardar tanque nuevo" : "Guardar tanque"}
      </button>
      {guardado && <div className="success-box">✓ Tanque agregado al catálogo.</div>}
    </form>
  );
}
