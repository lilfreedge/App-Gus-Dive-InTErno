"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ArticuloCombobox from "../ArticuloCombobox";
import { AUTORIZADO_POR_OPCIONES, MOTIVO_OPCIONES } from "@/lib/constantes";

export default function NuevaSalidaForm({ userId, nombreUsuario, articulos }) {
  const router = useRouter();
  const supabase = createClient();

  // V127 (maqueta V165, "4. ok"): varios artículos en la misma salida; el
  // motivo, quién autoriza y la nota valen para todos. Cada artículo se guarda
  // como su propia salida (igual que antes, una fila por artículo).
  const [filas, setFilas] = useState([{ k: 1, articuloId: "", cantidad: "1" }]);
  const cambiarFila = (k, cambios) => setFilas((l) => l.map((f) => (f.k === k ? { ...f, ...cambios } : f)));
  const [motivoSelect, setMotivoSelect] = useState(MOTIVO_OPCIONES[0]);
  const [motivoOtro, setMotivoOtro] = useState("");
  const [autorizadoPor, setAutorizadoPor] = useState("");
  const [nota, setNota] = useState("");
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState("");
  const [loading, setLoading] = useState(false);

  const esOtroMotivo = motivoSelect === "otro";
  const motivoFinal = esOtroMotivo ? motivoOtro.trim() : motivoSelect;

  function validar() {
    const e = {};
    filas.forEach((f) => {
      if (!f.articuloId) e[`articulo-${f.k}`] = "Elige un artículo válido del catálogo.";
      if (!f.cantidad || Number(f.cantidad) <= 0) e[`cantidad-${f.k}`] = "Pon la cantidad.";
    });
    if (!motivoFinal) e.motivo = "Este campo es obligatorio.";
    if (!autorizadoPor) e.autorizado = "Este campo es obligatorio.";
    return e;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    setErrorGeneral("");

    const e = validar();
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    setLoading(true);

    const { error } = await supabase.from("salidas").insert(
      filas.map((f) => ({
        user_id: userId,
        articulo_id: f.articuloId,
        articulo: articulos.find((a) => a.id === f.articuloId)?.nombre || "",
        cantidad: Number(f.cantidad),
        motivo: motivoFinal,
        autorizado_por: autorizadoPor,
        nota: nota.trim() || null,
        nombre_usuario_snapshot: nombreUsuario,
      }))
    );

    setLoading(false);

    if (error) {
      setErrorGeneral("No se pudo guardar. Intenta de nuevo.");
      return;
    }

    router.push("/salidas");
    router.refresh();
  }

  if (articulos.length === 0) {
    return (
      <div className="card">
        <div className="empty">
          Todavía no hay artículos en el catálogo. Pídele a un administrador que
          agregue artículos en "Base de datos" antes de registrar salidas.
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="card" noValidate>
      <div className="salida-art-fila">
        <label style={{ flex: 1 }}>
          {filas.length > 1 ? "Artículos" : "Artículo / pieza"} <span style={{ color: "var(--rojo)" }}>*</span>
        </label>
        <label className="salida-cant">
          Cantidad <span style={{ color: "var(--rojo)" }}>*</span>
        </label>
        {filas.length > 1 && <span className="salida-quitar" style={{ visibility: "hidden" }}>Quitar</span>}
      </div>
      {filas.map((f) => {
        const art = articulos.find((a) => a.id === f.articuloId);
        return (
          <div key={f.k} className={filas.length > 1 ? "salida-art" : undefined}>
            <div className="salida-art-fila">
              <div style={{ flex: 1, minWidth: 0 }}>
                <ArticuloCombobox
                  articulos={articulos}
                  articuloId={f.articuloId}
                  onChange={(id) => cambiarFila(f.k, { articuloId: id })}
                  hasError={!!errores[`articulo-${f.k}`]}
                />
              </div>
              <input
                className="salida-cant"
                type="number"
                min="1"
                step="1"
                aria-label="Cantidad"
                value={f.cantidad}
                onChange={(e) => cambiarFila(f.k, { cantidad: e.target.value })}
              />
              {filas.length > 1 && (
                <button type="button" className="salida-quitar" onClick={() => setFilas((l) => l.filter((x) => x.k !== f.k))}>
                  Quitar
                </button>
              )}
            </div>
            {/* V127: la descripción del artículo escogido. */}
            {art?.descripcion && <div className="salida-desc">{art.descripcion}</div>}
            {errores[`articulo-${f.k}`] && <div className="error-msg">⚠ {errores[`articulo-${f.k}`]}</div>}
            {errores[`cantidad-${f.k}`] && <div className="error-msg">⚠ {errores[`cantidad-${f.k}`]}</div>}
          </div>
        );
      })}
      <button
        type="button"
        className="salida-mas"
        onClick={() => setFilas((l) => [...l, { k: Math.max(...l.map((x) => x.k)) + 1, articuloId: "", cantidad: "1" }])}
      >
        + Agregar otro artículo
      </button>

      <label htmlFor="motivo">
        Motivo <span style={{ color: "var(--rojo)" }}>*</span>
      </label>
      <select
        id="motivo"
        value={motivoSelect}
        onChange={(e) => setMotivoSelect(e.target.value)}
      >
        {MOTIVO_OPCIONES.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
        <option value="otro">Otro (escribir)</option>
      </select>
      {esOtroMotivo && (
        <input
          type="text"
          value={motivoOtro}
          onChange={(e) => setMotivoOtro(e.target.value)}
          placeholder="Escribe el motivo..."
          style={{ marginTop: 8 }}
        />
      )}
      {errores.motivo && <div className="error-msg">⚠ {errores.motivo}</div>}

      <label htmlFor="autorizadoPor">
        Autorizado/responsable <span style={{ color: "var(--rojo)" }}>*</span>
      </label>
      <select
        id="autorizadoPor"
        value={autorizadoPor}
        onChange={(e) => setAutorizadoPor(e.target.value)}
      >
        <option value="">Selecciona...</option>
        {AUTORIZADO_POR_OPCIONES.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
      {errores.autorizado && <div className="error-msg">⚠ {errores.autorizado}</div>}

      <label htmlFor="nota">Nota</label>
      <textarea
        id="nota"
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        placeholder="Cualquier detalle extra (opcional)"
      />

      {errorGeneral && <div className="error-box">{errorGeneral}</div>}

      <button className="btn btn-primary" type="submit" disabled={loading}>
        {loading ? "Guardando..." : filas.length > 1 ? `Registrar salida (${filas.length} artículos)` : "Registrar salida"}
      </button>
    </form>
  );
}
