"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registrarCambio } from "@/lib/audit-client";
import MesAnioSelector, { mesAnioCompleto } from "@/components/MesAnioSelector";
import ConInfo from "@/components/ConInfo";
import { finDeMesMasMeses, mesAnioMenosMeses, MESES_INSPECCION_TANQUE, MESES_HIDROSTATICA } from "@/lib/fechas";
import { CamposDescripcionTanque, CamposFabricacionTanque, claseFalta } from "@/components/CamposTanque";
import { datosDeTanque, armarDescripcion, faltaColumnaTanque } from "@/lib/tanques";

// V33: `reactivar` -- ver page.js. Al guardar, además de los datos, el
// tanque vuelve a quedar activo.
export default function EditarTanqueForm({ tanque, reactivar = false }) {
  const router = useRouter();
  const supabase = createClient();
  const [codigo, setCodigo] = useState(tanque.codigo || "");
  // V133 (maqueta V174): la descripción se arma con material, tamaño y gas
  // (lib/tanques.js). Sin el SQL de la V133, se leen de la descripción de hoy.
  const [desc, setDesc] = useState(() => datosDeTanque(tanque));
  const [serie, setSerie] = useState(tanque.serie || "");
  const [fabricante, setFabricante] = useState(tanque.fabricante || "");
  const [fechaFab, setFechaFab] = useState(tanque.fecha_fabricacion ? String(tanque.fecha_fabricacion).slice(0, 7) : "");
  // V32 (pedido explícito: poder editar la fecha de inspección visual y la de
  // prueba hidrostática "por si algún día hay que ponerle la mano a eso";
  // decidido: pedir la ÚLTIMA con mes y año, igual que Nuevo tanque). Se
  // guarda la PRÓXIMA, así que la última se precarga a partir de ella.
  const inicialInsp = mesAnioMenosMeses(tanque.proxima_inspeccion, MESES_INSPECCION_TANQUE);
  const inicialHidro = mesAnioMenosMeses(tanque.proxima_hidrostatica, MESES_HIDROSTATICA);
  const [ultimaInspeccion, setUltimaInspeccion] = useState(inicialInsp);
  const [ultimaHidro, setUltimaHidro] = useState(inicialHidro);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const codigoLimpio = codigo.trim();
    // Si todavía no se escogió nada, se queda la descripción de hoy.
    const descripcionLimpia = armarDescripcion(desc) || (tanque.descripcion || "").trim();
    const serieLimpia = serie.trim();

    if (!codigoLimpio) return;
    if (fechaFab && !mesAnioCompleto(fechaFab)) {
      return setError("Elige el mes y el año de la fecha de fabricación, o deja los dos vacíos.");
    }
    if (ultimaInspeccion && !mesAnioCompleto(ultimaInspeccion)) {
      return setError("Elige el mes y el año de la última inspección visual.");
    }
    if (ultimaHidro && !mesAnioCompleto(ultimaHidro)) {
      return setError("Elige el mes y el año de la última prueba hidrostática, o deja los dos vacíos.");
    }

    setLoading(true);

    // Guarda también el "después" (item 11, pedido explícito, 27-sep-2026:
    // "pon este mismo formato de historial en app interno") -- mismo
    // patrón que ya usa App Equipos de clientes (item 20).
    const cambios = { codigo: codigoLimpio, descripcion: descripcionLimpia || null, serie: serieLimpia || null };
    // Solo se tocan las fechas si se cambiaron (así no se "redondea" una
    // próxima fecha que nadie tocó).
    if (ultimaInspeccion && ultimaInspeccion !== inicialInsp) {
      cambios.proxima_inspeccion = finDeMesMasMeses(ultimaInspeccion, MESES_INSPECCION_TANQUE);
    }
    if (ultimaHidro !== inicialHidro) {
      cambios.proxima_hidrostatica = ultimaHidro ? finDeMesMasMeses(ultimaHidro, MESES_HIDROSTATICA) : null;
    }
    if (reactivar) {
      cambios.activo = true;
      cambios.inactivado_en = null;
      cambios.motivo_inactivo = null;
    }
    // V133: columnas nuevas (migration_121).
    const nuevos = {
      material: desc.material || null,
      tamano: desc.tamano || null,
      gas: desc.gas || null,
      nota: (desc.nota || "").trim() || null,
      fabricante: fabricante.trim() || null,
      fecha_fabricacion: fechaFab ? `${fechaFab}-01` : null,
    };

    await registrarCambio(supabase, {
      tabla: "tanques_alquiler",
      registroId: tanque.id,
      accion: "editar",
      datosAnteriores: tanque,
      datosNuevos: { ...cambios, ...nuevos },
    });

    let { error } = await supabase.from("tanques_alquiler").update({ ...cambios, ...nuevos }).eq("id", tanque.id);
    // Sin el SQL de la V133: se guarda lo de siempre (la descripción ya
    // armada incluida) y se avisa si había fabricante o fecha.
    let sinColumnas = false;
    if (error && faltaColumnaTanque(error)) {
      sinColumnas = true;
      ({ error } = await supabase.from("tanques_alquiler").update(cambios).eq("id", tanque.id));
    }
    setLoading(false);

    if (error) {
      if (error.message.toLowerCase().includes("duplicate")) {
        setError(
          reactivar
            ? `Ya hay otro tanque activo con el código ${codigoLimpio}. Cámbiale el código a uno de los dos antes de reactivarlo.`
            : "Ya hay otro tanque ACTIVO con ese código."
        );
      } else {
        setError("No se pudo guardar. Intenta de nuevo.");
      }
      return;
    }
    if (sinColumnas && (nuevos.fabricante || nuevos.fecha_fabricacion)) {
      setError("Se guardó todo menos el fabricante y la fecha de fabricación: falta correr el SQL de la V133 en Supabase.");
      router.refresh();
      return;
    }

    router.push(`/catalogo/tanques/${tanque.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="card">
      {reactivar && (
        <div className="aviso-box" style={{ marginTop: 0, marginBottom: 14 }}>
          <b>{tanque.codigo}</b> está inactivo{tanque.motivo_inactivo ? `: ${tanque.motivo_inactivo.toLowerCase()}` : ""}.
          Revisa sus datos y guarda para reactivarlo. Su historial (con el rechazo) se queda igual.
        </div>
      )}
      <label htmlFor="codigo" style={{ marginTop: 0 }}>
        Código <span className="req">*</span>
      </label>
      <input
        id="codigo"
        type="text"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value)}
        placeholder="Ej: TQ-014"
      />

      <CamposDescripcionTanque valor={desc} onChange={setDesc} descripcionAntes={tanque.descripcion || ""} marcar />

      <div className={claseFalta(true, !serie.trim())}>
      <label htmlFor="serie">Número de serie</label>
      <input
        id="serie"
        type="text"
        value={serie}
        onChange={(e) => setSerie(e.target.value)}
        placeholder="Ej: AL80-2024-00123"
      />
      </div>

      <CamposFabricacionTanque fabricante={fabricante} onFabricante={setFabricante} fecha={fechaFab} onFecha={setFechaFab} marcar />

      {/* V152 (nota del 29-dic): primero la hidrostática y después la inspección visual ("intercambiamos de lugar"). */}
      <div className={claseFalta(true, !mesAnioCompleto(ultimaHidro))}>
      <ConInfo
        style={{ margin: "14px 0 6px" }}
        texto="Vence al final del mes, 5 años después. Si la dejas vacía, queda sin prueba registrada. Si después se registra una prueba hidrostática de este tanque, la próxima fecha se vuelve a calcular sola."
      >
        <label htmlFor="ultima_hidro" style={{ margin: 0 }}>Última prueba hidrostática</label>
      </ConInfo>
      <MesAnioSelector
        id="ultima_hidro"
        valor={ultimaHidro}
        onChange={setUltimaHidro}
        anioActual={new Date().getFullYear()}
      />
      </div>

      <div className={claseFalta(true, !mesAnioCompleto(ultimaInspeccion))}>
      <ConInfo
        style={{ margin: "14px 0 6px" }}
        texto="Vence al final del mes, 2 años después. Si después se registra una inspección de este tanque, la próxima fecha se vuelve a calcular sola."
      >
        <label htmlFor="ultima_inspeccion" style={{ margin: 0 }}>Última inspección visual</label>
      </ConInfo>
      <MesAnioSelector
        id="ultima_inspeccion"
        valor={ultimaInspeccion}
        onChange={setUltimaInspeccion}
        anioActual={new Date().getFullYear()}
        aniosAtras={10}
      />
      </div>

      {error && <div className="error-box">{error}</div>}
      <button className="btn btn-primary" style={{ marginTop: 20 }} type="submit" disabled={loading}>
        {loading ? "Guardando..." : reactivar ? "Guardar y reactivar" : "Guardar cambios"}
      </button>
    </form>
  );
}
