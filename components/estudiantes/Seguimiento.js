"use client";

import { useState } from "react";
import { listoParaAlmacen, faltaClases, fechaCursoCorta, hoyISO, cierreCurso } from "@/lib/estudiantes/modelo";
import { DatosSnsi, FormProcesar } from "./Procesar";

// V124 (maquetas V156–V158, "13. B"): el Seguimiento del Inicio pasa a ser una
// ventana con pestañas, con lo que hay que hacer y el botón para hacerlo ahí
// mismo: los que terminaron el curso ("Listo para procesar"), los que hay que
// procesar en SNSI, el pago al instructor y los cursos para cerrar. Ya no están
// "Pendiente por cobrar" ni los cuadros de antes.
const cursoDe = (db, e) => db.cursos.find((c) => c.id === e.cursoId) || db.cursos.find((c) => c.nombre === e.curso) || null;
const buzoDe = (db, e) => db.buzos.find((b) => b.id === e.buzoId) || { nombre: "—" };
const fechaDe = (db, e) => (db.fechas || []).find((f) => f.id === e.fechaId) || null;
const cursoYFecha = (db, e) => {
  const f = fechaDe(db, e);
  const ini = f?.inicio || e.fechaInicio;
  return `${e.curso || cursoDe(db, e)?.nombre || ""}${ini ? ` · ${fechaCursoCorta(ini)}` : ""}`;
};

export default function Seguimiento({ db, p, ops, ir, avisar }) {
  const hoy = hoyISO();
  const terminaron = db.estudiantes.filter((e) => listoParaAlmacen(e, cursoDe(db, e)));
  const porProcesar = db.estudiantes.filter((e) => e.estado === "almacen");
  // Pago al instructor: por curso, los que ya terminaron clases y examen y no se le ha pagado.
  const sinPago = db.estudiantes.filter((e) => !["cancelado", "espera"].includes(e.estado) && !e.etapas?.pago_instructor && faltaClases(e, cursoDe(db, e)).length === 0);
  const grupos = Object.values(
    sinPago.reduce((a, e) => {
      const k = e.fechaId || `sin:${e.instructor || ""}:${e.curso}`;
      (a[k] = a[k] || { k, f: fechaDe(db, e), instructor: e.instructor || fechaDe(db, e)?.instructor || "", gente: [] }).gente.push(e);
      return a;
    }, {})
  );
  const paraCerrar = (db.fechas || []).filter((f) => f.activo && f.conCierre && !f.cerradoEn && f.inicio <= hoy && cierreCurso(db, f, db.cursos.find((c) => c.id === f.cursoId)).listo);
  const TABS = [
    { k: "term", t: "Terminaron el curso", n: terminaron.length },
    { k: "proc", t: "Por procesar en SNSI", n: porProcesar.length },
    { k: "instr", t: "Pago al instructor", n: grupos.length },
    { k: "cerrar", t: "Cursos para cerrar", n: paraCerrar.length },
  ];
  const [tab, setTab] = useState(() => (TABS.find((x) => x.n > 0) || TABS[0]).k);
  const vacio = (t) => <div className="hint-text ce-seg-vacio">{t}</div>;
  const nombre = (e) => (
    <a className="vj-link" onClick={() => ir(`estudiante:${e.id}`)} style={{ cursor: "pointer" }}>
      <b>{buzoDe(db, e).nombre}</b>
    </a>
  );
  return (
    <div className="card ce-seg">
      <div className="ce-seg-tabs">
        {TABS.map((x) => (
          <button key={x.k} type="button" className={tab === x.k ? "on" : ""} onClick={() => setTab(x.k)}>
            {x.t} ({x.n})
          </button>
        ))}
      </div>
      {tab === "term" &&
        (terminaron.length
          ? terminaron.map((e) => (
              <div key={e.id} className="ce-seg-fila">
                <span>
                  {nombre(e)}
                  <small>{cursoYFecha(db, e)} · terminó todo</small>
                </span>
                {p.listo && (
                  <button type="button" className="btn btn-primary vj-mini" onClick={() => ops.cambiarEst(e, { estado: "almacen", etapas: { ...(e.etapas || {}), mandado: ops.sello() } }, "Lo marcó listo para procesar", "En curso", "Pendiente procesar")}>
                    Listo para procesar
                  </button>
                )}
              </div>
            ))
          : vacio("Nadie por ahora."))}
      {tab === "proc" &&
        (porProcesar.length
          ? porProcesar.map((e) => (
              <div key={e.id} className="ce-seg-fila col">
                <span>
                  {nombre(e)}
                  <small>{cursoYFecha(db, e)}</small>
                </span>
                <DatosSnsi b={buzoDe(db, e)} avisar={avisar} />
                {p.almacen && <FormProcesar est={e} b={buzoDe(db, e)} ops={ops} avisar={avisar} corto />}
              </div>
            ))
          : vacio("Nadie por procesar."))}
      {tab === "instr" &&
        (grupos.length
          ? grupos.map((g) => (
              <div key={g.k} className="ce-seg-fila">
                <span>
                  <b>{g.instructor || "Sin instructor"}</b>
                  <small>
                    Pago de {g.gente.length} estudiante{g.gente.length === 1 ? "" : "s"} · {cursoYFecha(db, g.gente[0])}
                  </small>
                </span>
                {p.pago_instructor && (
                  <button
                    type="button"
                    className="btn secondary vj-mini"
                    onClick={async () => {
                      for (const e of g.gente) await ops.cambiarEst(e, { etapas: { ...(e.etapas || {}), pago_instructor: ops.sello() } }, `Pagó al instructor${e.instructor ? ` (${e.instructor})` : ""}`);
                      avisar?.("Pago al instructor marcado");
                    }}
                  >
                    Marcar pagado
                  </button>
                )}
              </div>
            ))
          : vacio("No hay pagos pendientes."))}
      {tab === "cerrar" &&
        (paraCerrar.length
          ? paraCerrar.map((f) => {
              const c = db.cursos.find((x) => x.id === f.cursoId);
              return (
                <div key={f.id} className="ce-seg-fila">
                  <span>
                    <a className="vj-link" onClick={() => ir(`curso:${f.id}`)} style={{ cursor: "pointer" }}>
                      <b>
                        {c?.nombre || "Curso"} · {fechaCursoCorta(f.inicio)}
                      </b>
                    </a>
                    <small>Todo listo</small>
                  </span>
                  {p.cerrar && (
                    <button type="button" className="btn btn-primary vj-mini" onClick={() => window.confirm("¿Cerrar este curso? Sale de Cursos abiertos y queda en Más › Historial de cursos.") && ops.cerrarFecha(f, true, c?.nombre)}>
                      Cerrar curso
                    </button>
                  )}
                </div>
              );
            })
          : vacio("Ninguno por ahora."))}
    </div>
  );
}
