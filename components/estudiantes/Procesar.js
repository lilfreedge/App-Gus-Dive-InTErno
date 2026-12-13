"use client";

import { useState } from "react";
import { Atras } from "@/components/viajes/Piezas";
import { fechaCursoCorta } from "@/lib/estudiantes/modelo";

// V124 (maquetas V157/V158, nota 13-dic: "Listo para procesar → en 'Procesar
// estudiantes' se pone el No. y Procesado (también desde la ficha del estudiante
// directo) → listo (SNSI le envía su certificación por correo)". "Para procesarlo
// es necesario que muestre el nombre del estudiante, su fecha de nacimiento, su
// correo, por ahora solo eso.") Lo que usan la ficha y Más › Procesar estudiantes.
// "El botón ... de procesar estudiantes es exclusivamente para eso, no permitas
// notificar desde ahí": aquí no hay WhatsApp; el aviso (opcional) está en la ficha.

const NIVELES = ["Open Water Diver", "OWD + Nitrox", "Advanced OWD", "Rescue Diver", "Divemaster", "Instructor Course", "Freediving"];
const dmy = (iso) => {
  const [a, m, d] = String(iso || "").slice(0, 10).split("-");
  return a ? `${d}/${m}/${a}` : "";
};

// Lo que le falta para poder procesarlo en SNSI.
export const faltaSnsi = (b) => [!String(b?.correo || "").trim() && "el correo", !b?.nac && "la fecha de nacimiento"].filter(Boolean);

// Procesado: el No. de certificación y ya terminó (SNSI le manda su certificación por correo).
export async function procesarEst(ops, est, b, no) {
  const n = String(no || "").trim().toUpperCase();
  if (!n) return false;
  const ok = await ops.cambiarEst(est, { numeroCert: n, estado: "entregada", etapas: { ...(est.etapas || {}), procesado: ops.sello() } }, "Lo procesó en SNSI", "Pendiente procesar", `No. ${n}`);
  // "53. si y viceversa": su nivel en Buceos se pone solo.
  await ops.cambiarBuzo(b, { agencia: est.escuela || b.agencia, cert: n, ...(NIVELES.includes(est.curso) ? { nivel: est.curso } : {}) });
  return ok;
}

// Nombre, fecha de nacimiento y correo, cada uno con "Copiar".
export function DatosSnsi({ b, avisar }) {
  const copiar = (t, que) => {
    try {
      navigator.clipboard.writeText(t).then(
        () => avisar?.(`${que} copiado`),
        () => avisar?.(t)
      );
    } catch {
      avisar?.(t);
    }
  };
  const filas = [
    ["Nombre", b?.nombre || ""],
    ["Nació", dmy(b?.nac)],
    ["Correo", String(b?.correo || "").trim()],
  ];
  return (
    <div className="ce-snsi">
      {filas.map(([t, v]) => (
        <div key={t} className="ce-snsi-f">
          <span>{t}</span>
          {v ? <b>{v}</b> : <b className="falta">Falta</b>}
          {v && (
            <button type="button" className="ce-snsi-copiar" onClick={() => copiar(v, t)}>
              Copiar
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

// El No. y "Procesado" (en la ficha y en la ventana).
export function FormProcesar({ est, b, ops, avisar, alProcesar, corto = false }) {
  const [no, setNo] = useState(est.numeroCert || "");
  const [guardando, setGuardando] = useState(false);
  const falta = faltaSnsi(b);
  return (
    <>
      <div className="ce-proc-form">
        <input className="ce-input-corto" value={no} onChange={(e) => setNo(e.target.value.toUpperCase())} placeholder={corto ? "No." : "No. de certificación"} />
        <button
          type="button"
          className="btn btn-primary vj-mini"
          disabled={!no.trim() || falta.length > 0 || guardando}
          onClick={async () => {
            setGuardando(true);
            const ok = await procesarEst(ops, est, b, no);
            setGuardando(false);
            if (ok !== false) {
              avisar?.(`${String(b.nombre || "").split(" ")[0]}: procesado`);
              alProcesar?.();
            }
          }}
        >
          {guardando ? "Guardando…" : "Procesado"}
        </button>
      </div>
      {falta.length > 0 && <div className="ce-proc-falta">Falta {falta.join(" y ")}: ponlo en su ficha › Sus datos › Editar.</div>}
    </>
  );
}

// Más › Procesar estudiantes: los que tienen "Listo para procesar".
export function ProcesarEstudiantes({ db, p, ops, ir, avisar }) {
  const lista = db.estudiantes
    .filter((e) => e.estado === "almacen")
    .map((e) => ({ e, b: db.buzos.find((x) => x.id === e.buzoId) || {}, f: (db.fechas || []).find((x) => x.id === e.fechaId) || null }))
    .sort((x, y) => String(x.f?.inicio || x.e.fechaInicio || "").localeCompare(String(y.f?.inicio || y.e.fechaInicio || "")) || String(x.b.nombre || "").localeCompare(String(y.b.nombre || "")));
  return (
    <>
      <Atras onClick={() => ir("mas")}>Más</Atras>
      <h1 className="page-title">Procesar estudiantes</h1>
      <div className="hint-text" style={{ marginBottom: 12 }}>
        Los que tienen "Listo para procesar". Con su nombre, fecha de nacimiento y correo los procesas en SNSI; aquí pones el No. de certificación y "Procesado". SNSI le envía su certificación por correo.
      </div>
      {!lista.length && <div className="card hint-text">Nadie por procesar.</div>}
      {lista.map(({ e, b, f }) => (
        <div key={e.id} className="card ce-proc">
          <div className="ce-proc-cab">
            <a className="vj-link" onClick={() => ir(`estudiante:${e.id}`)} style={{ cursor: "pointer" }}>
              <b>{b.nombre}</b>
            </a>
            <span className="hint-text">
              {e.curso}
              {f?.inicio || e.fechaInicio ? ` · ${fechaCursoCorta(f?.inicio || e.fechaInicio)}` : ""}
            </span>
          </div>
          <DatosSnsi b={b} avisar={avisar} />
          {p.almacen ? <FormProcesar est={e} b={b} ops={ops} avisar={avisar} /> : <div className="hint-text">No tienes el permiso "Procesar".</div>}
        </div>
      ))}
    </>
  );
}
