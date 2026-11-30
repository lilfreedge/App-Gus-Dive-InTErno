"use client";

import { IconCamera } from "./icons";

// Campo de foto reutilizable (Compresores, migración 14): un input de
// archivo que solo guarda el File en memoria -- la subida real a Storage
// pasa al enviar el formulario completo (ver lib/storage-client.js).
// V117 (maqueta V119 aprobada: "246. sí", "247. B"; pedido de la tienda: "favor
// de agregar poder elegir una foto desde el álbum; ya que solo deja agregarlo en
// la cámara"): ya no abre la cámara directo; el celular pregunta Tomar foto,
// Fototeca o Elegir archivo. Así quedan todas las fotos de compresores. Solo la
// foto del equipo al registrar una orden (App Equipos de clientes) sigue con la
// cámara directo (`camaraDirecto`), porque no entraba en la B.
export default function CampoFoto({ id, label, file, onChange, required, camaraDirecto = false }) {
  return (
    <div>
      <label htmlFor={id} style={{ marginBottom: 6 }}>
        {label} {required && <span className="req">*</span>}
      </label>
      <label htmlFor={id} className="campo-foto-btn">
        <IconCamera size={16} />
        {file ? "Cambiar foto" : "Adjuntar foto"}
      </label>
      <input
        id={id}
        type="file"
        accept="image/*"
        capture={camaraDirecto ? "environment" : undefined}
        style={{ display: "none" }}
        onChange={(e) => onChange(e.target.files?.[0] || null)}
      />
      {file && <div className="hint-text" style={{ marginTop: 4, marginBottom: 0 }}>✓ {file.name}</div>}
    </div>
  );
}
