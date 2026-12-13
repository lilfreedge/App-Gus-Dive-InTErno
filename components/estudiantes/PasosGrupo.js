"use client";

import { useState } from "react";
import { IconBook, IconDivingMask, IconPackage, IconCheck, IconX } from "@/components/icons";
import { GRUPOS_PASOS, PASOS_EN_GRUPO, PASOS, nombrePasoGrupo, valorPaso, hechoPaso, leTocaPaso, nombreValorPaso, nombreExamen, primerNombre, hoyISO } from "@/lib/estudiantes/modelo";

// V95 (maqueta v95, aprobada): marcar pasos del curso a varios estudiantes a
// la vez. "A": desde la página del curso (escoger uno o varios pasos y
// desmarcar a quien no vino). "C": desde la ficha, al marcar Listo pregunta si
// también es para los demás del mismo curso. Todo queda en la bitácora, una
// línea por cada paso de cada estudiante, y se puede deshacer.

const ICONOS = { libro: IconBook, mascara: IconDivingMask, caja: IconPackage };
const ORDEN = GRUPOS_PASOS.flatMap((g) => g.ks);
const yLista = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}`);
// Copias de cursoDe/buzoDe de Inicio.js (así este archivo no depende de Inicio).
const nombreDe = (db, e) => db.buzos.find((b) => b.id === e.buzoId)?.nombre || "—";
const cursoDeEst = (db, e) => db.cursos.find((c) => c.id === e.cursoId) || db.cursos.find((c) => c.nombre === e.curso) || null;
const valorListo = (k) => (k === "examen" ? "aprobado" : "listo");

// Arma la lista para ops.marcarEnGrupo a partir de cambios [{ est, k, antes, despues }].
function armar(db, cambios, deshacer) {
  const porEst = new Map();
  for (const x of cambios) {
    if (!porEst.has(x.est.id)) porEst.set(x.est.id, []);
    porEst.get(x.est.id).push(x);
  }
  const lista = [];
  for (const xs of porEst.values()) {
    const est = xs[0].est;
    const pasos = { ...(est.pasos || {}) };
    let tocaPasos = false;
    let examen;
    const lineas = [];
    // V122 (maqueta V138): la fecha de cada paso marcado, para el récord de
    // entrenamiento (etapas.pasosEn: { teoria1: "2027-01-11", … }).
    const pasosEn = { ...(est.etapas?.pasosEn || {}) };
    for (const x of xs) {
      if (["listo", "aprobado"].includes(x.despues)) pasosEn[x.k] = hoyISO();
      else delete pasosEn[x.k];
      if (x.k === "examen") examen = x.despues;
      else {
        pasos[x.k] = x.despues;
        tocaPasos = true;
      }
      lineas.push({ texto: `${deshacer ? "Deshizo " : ""}${nombrePasoGrupo(x.k)} (en grupo): ${nombreDe(db, est)}`, antes: nombreValorPaso(x.k, x.antes), despues: nombreValorPaso(x.k, x.despues) });
    }
    lista.push({ est, cambios: { ...(tocaPasos ? { pasos } : {}), ...(examen !== undefined ? { examen } : {}), etapas: { ...(est.etapas || {}), pasosEn } }, lineas });
  }
  return lista;
}

export function MarcarEnGrupo({ db, c, gente, ops }) {
  const [abierto, setAbierto] = useState(false);
  const [sel, setSel] = useState([]);
  const [marcas, setMarcas] = useState({});
  const [ultimo, setUltimo] = useState(null);
  const [guardando, setGuardando] = useState(false);

  // Solo los que están en el paso 1 (Curso): en los demás ya no se tocan los pasos.
  const enCurso = gente.filter((e) => e.estado === "curso");
  const grupos = GRUPOS_PASOS.map((g) => ({ ...g, ks: g.ks.filter((k) => enCurso.some((e) => leTocaPaso(e, c, k))) })).filter((g) => g.ks.length);

  // Lo que se le marca a cada uno: los pasos en Pendiente. El examen solo si está
  // en Pendiente (si está en "Repetir" u otro, se cambia en su ficha).
  const porMarcar = (e, k) => leTocaPaso(e, c, k) && valorPaso(e, k) === "pendiente";
  const pendienteDe = (e, ks = sel) => ks.some((k) => porMarcar(e, k));
  const porDefecto = (e, ks) => pendienteDe(e, ks);

  function tocar(k) {
    const nuevo = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k].sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b));
    setSel(nuevo);
    setMarcas(Object.fromEntries(enCurso.map((e) => [e.id, porDefecto(e, nuevo)])));
  }
  const elegidos = enCurso.filter((e) => marcas[e.id] && pendienteDe(e));

  async function marcar() {
    const cambios = [];
    for (const e of elegidos) for (const k of sel) if (porMarcar(e, k)) cambios.push({ est: e, k, antes: valorPaso(e, k), despues: valorListo(k) });
    if (!cambios.length) return;
    setGuardando(true);
    const ok = await ops.marcarEnGrupo(armar(db, cambios, false));
    setGuardando(false);
    if (ok) {
      const n = new Set(cambios.map((x) => x.est.id)).size;
      setUltimo({ cambios: cambios.map((x) => ({ id: x.est.id, k: x.k, antes: x.antes, despues: x.despues })), texto: `${yLista(sel.map(nombrePasoGrupo))}: marcado a ${n} estudiante${n === 1 ? "" : "s"}.` });
      setAbierto(false);
      setSel([]);
    }
  }

  async function deshacer() {
    // Solo se devuelve lo que sigue como quedó (si alguien lo cambió después, se deja).
    const cambios = [];
    for (const x of ultimo.cambios) {
      const est = db.estudiantes.find((y) => y.id === x.id);
      if (est && valorPaso(est, x.k) === x.despues) cambios.push({ est, k: x.k, antes: x.despues, despues: x.antes });
    }
    if (await ops.marcarEnGrupo(armar(db, cambios, true))) setUltimo(null);
  }

  if (!enCurso.length || !grupos.length) return null;
  const pas = sel.filter((k) => k !== "examen").map(nombrePasoGrupo);
  const resumen = [pas.length ? `${yLista(pas)} ${pas.length === 1 ? "queda" : "quedan"} Listo.` : "", sel.includes("examen") ? "Examen queda Aprobado." : ""].filter(Boolean).join(" ");

  return (
    <div className="ce-gp-zona">
      {ultimo && (
        <div className="ce-gp-hecho">
          <span>{ultimo.texto}</span>
          <span className="ce-gp-hecho-acc">
            <button type="button" className="ce-gp-deshacer" onClick={deshacer}>
              Deshacer
            </button>
            <button type="button" className="ce-gp-cerrar" aria-label="Cerrar" onClick={() => setUltimo(null)}>
              <IconX size={16} />
            </button>
          </span>
        </div>
      )}
      {!abierto ? (
        <button
          type="button"
          className="btn ce-gp-boton"
          onClick={() => {
            setAbierto(true);
            setSel([]);
            setMarcas({});
          }}
        >
          Marcar pasos en grupo
        </button>
      ) : (
        <div className="ce-gp-panel">
          <h3>¿Qué pasos hicieron?</h3>
          <div className="hint-text" style={{ marginTop: 2 }}>
            Toca uno o varios. Tócalo otra vez para quitarlo.
          </div>
          {grupos.map((g) => {
            const Ico = ICONOS[g.icono];
            return (
              <div key={g.t}>
                <div className="ce-gp-t">
                  <Ico size={16} />
                  {g.t}
                </div>
                <div className="ce-gp-g">
                  {g.ks.map((k) => {
                    const qs = enCurso.filter((e) => leTocaPaso(e, c, k));
                    const n = qs.length;
                    const l = qs.filter((e) => hechoPaso(e, k)).length;
                    const lleno = l === n;
                    const ex = k === "examen";
                    return (
                      <button key={k} type="button" disabled={lleno} className={`ce-gp${lleno ? " lleno" : sel.includes(k) ? " sel" : ""}`} onClick={() => tocar(k)}>
                        <span className="ok">
                          <IconCheck size={12} />
                        </span>
                        <b>{nombrePasoGrupo(k)}</b>
                        <span className="bar">
                          <i style={{ width: `${Math.round((l / n) * 100)}%` }} />
                        </span>
                        <small>{lleno ? (ex ? "Todos aprobados" : "Todos listos") : `${l} de ${n} ${ex ? "aprobados" : "listos"}`}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {sel.length > 0 && (
            <>
              <h3 style={{ marginTop: 18 }}>¿Quiénes hicieron {yLista(sel.map(nombrePasoGrupo))}?</h3>
              <div className="hint-text" style={{ marginTop: 2 }}>
                Ya vienen todos marcados. Desmarca a quien no vino.
              </div>
              <div style={{ marginTop: 6 }}>
                {enCurso.map((e) => {
                  const toca = sel.filter((k) => leTocaPaso(e, c, k));
                  const ya = !pendienteDe(e);
                  const parte = toca.filter((k) => hechoPaso(e, k));
                  const exOtro = toca.includes("examen") && !hechoPaso(e, "examen") && valorPaso(e, "examen") !== "pendiente";
                  const nota = [parte.length ? `Ya tiene ${yLista(parte.map(nombrePasoGrupo))}` : "", exOtro ? `Examen: ${nombreExamen(valorPaso(e, "examen"))}, se cambia en su ficha` : ""].filter(Boolean).join(" · ");
                  return (
                    <label key={e.id} className={`ce-gp-marca${ya ? " off" : ""}`}>
                      <input type="checkbox" checked={ya || !!marcas[e.id]} disabled={ya} onChange={(ev) => setMarcas({ ...marcas, [e.id]: ev.target.checked })} />
                      <span>
                        {nombreDe(db, e)}
                        {!ya && nota && <small>{nota}</small>}
                      </span>
                      {ya && <span className="ya">{!toca.length ? "No le toca" : exOtro ? "En su ficha" : "Ya lo tiene"}</span>}
                    </label>
                  );
                })}
              </div>
              <div className="hint-text" style={{ fontWeight: 700, marginTop: 10 }}>
                {resumen}
              </div>
            </>
          )}
          <div className="ce-gp-pie">
            {sel.length > 0 && (
              <button type="button" className="btn ce-gp-boton" disabled={!elegidos.length || guardando} onClick={marcar}>
                {guardando ? "Guardando…" : elegidos.length ? `Marcar ${sel.length === 1 ? nombrePasoGrupo(sel[0]) : `${sel.length} pasos`} a ${elegidos.length} estudiante${elegidos.length === 1 ? "" : "s"}` : "Marca al menos uno"}
              </button>
            )}
            <button type="button" className="btn secondary" onClick={() => setAbierto(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// "C": los demás del mismo curso (misma fecha, en el paso 1) que tienen ese paso pendiente.
export function otrosParaPaso(db, est, k) {
  if (!est.fechaId || !PASOS_EN_GRUPO.includes(k) || k === "examen") return [];
  return db.estudiantes.filter((x) => x.id !== est.id && x.fechaId === est.fechaId && x.estado === "curso" && leTocaPaso(x, cursoDeEst(db, x), k) && valorPaso(x, k) === "pendiente");
}

export function TambienParaOtros({ db, est, k, ops, alCerrar }) {
  const otros = otrosParaPaso(db, est, k);
  const [marcas, setMarcas] = useState(() => Object.fromEntries(otros.map((x) => [x.id, true])));
  const [guardando, setGuardando] = useState(false);
  if (!otros.length) return null;
  const elegidos = otros.filter((x) => marcas[x.id] !== false);
  async function marcar() {
    setGuardando(true);
    const ok = await ops.marcarEnGrupo(armar(db, elegidos.map((x) => ({ est: x, k, antes: valorPaso(x, k), despues: "listo" })), false));
    setGuardando(false);
    if (ok) alCerrar(elegidos.length);
  }
  return (
    <div className="ce-gp-panel ce-gp-tambien">
      <h3>¿{nombrePasoGrupo(k)} también para los demás de este curso?</h3>
      {otros.map((x) => (
        <label key={x.id} className="ce-gp-marca">
          <input type="checkbox" checked={marcas[x.id] !== false} onChange={(ev) => setMarcas({ ...marcas, [x.id]: ev.target.checked })} />
          <span>{nombreDe(db, x)}</span>
        </label>
      ))}
      <div className="ce-gp-pie">
        <button type="button" className="btn ce-gp-boton" disabled={!elegidos.length || guardando} onClick={marcar}>
          {guardando ? "Guardando…" : "Marcar a los seleccionados"}
        </button>
        <button type="button" className="btn secondary" onClick={() => alCerrar(0)}>
          Solo a {primerNombre(nombreDe(db, est))}
        </button>
      </div>
    </div>
  );
}

// V122 (maqueta V136/V137, "2. me gusta la opción 2, tabla de pasos"): en la
// página del curso, en vez de "Marcar pasos en grupo". Estudiantes en filas
// y pasos en columnas. Tocar el nombre de un paso: se marca a varios (con
// confirmación). Tocar un círculo: se marca o se quita a uno. Con
// "Deshacer". Orden de "Documentos y entrega" (V137, foto 4): Gorra, Cédula,
// Foto, Equipos, Récord de entrenamiento.
const GRUPOS_TABLA = [
  { t: "Clases y mar", ks: ["teoria1", "teoria2", "teoria3", "examen", "piscina", "caleta1", "caleta2", "caletaNocturna"] },
  { t: "Documentos y entrega", ks: ["gorra", "identificacion", "foto", "equipos", "record"] },
];
const cortoTabla = (k) => (k === "examen" ? "Examen" : PASOS.find((p) => p.k === k)?.corto || k);

// V124 (sub permisos): las columnas de "Entregas" con ese permiso; las demás (clases y
// examen) con "Marcar clases y examen". Sin `p`, todas.
const ENTREGAS_TABLA = ["record", "identificacion", "foto", "equipos", "gorra"];
export function TablaPasos({ db, c, gente, ops, p }) {
  const puede = (k) => !p || (ENTREGAS_TABLA.includes(k) ? p.entregas : p.clases);
  const [gi, setGi] = useState(0);
  const [col, setCol] = useState(null);
  const [marcas, setMarcas] = useState({});
  const [ultimo, setUltimo] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const enCurso = gente.filter((e) => e.estado === "curso");
  const grupos = GRUPOS_TABLA.map((g) => ({ ...g, ks: g.ks.filter((k) => puede(k) && enCurso.some((e) => leTocaPaso(e, c, k))) })).filter((g) => g.ks.length);
  if (!enCurso.length || !grupos.length) return null;
  const g = grupos[Math.min(gi, grupos.length - 1)];
  const nombre = (e) => nombreDe(db, e);

  async function aplicar(cambios, texto) {
    if (!cambios.length) return;
    setGuardando(true);
    const ok = await ops.marcarEnGrupo(armar(db, cambios, false));
    setGuardando(false);
    if (ok) {
      setUltimo({ cambios: cambios.map((x) => ({ id: x.est.id, k: x.k, antes: x.antes, despues: x.despues })), texto });
      // V122: el récord de entrenamiento cambió; su copia en el Drive se pone al día sola.
      if (ops.copiaDrive) [...new Map(cambios.map((x) => [x.est.id, x.est])).values()].forEach((e) => ops.copiaDrive(e));
    }
  }
  // Un círculo: si está listo, vuelve a pendiente; si no, queda listo (el examen, aprobado).
  function tocarCelda(e, k) {
    if (guardando || !leTocaPaso(e, c, k)) return;
    const v = valorPaso(e, k);
    if (v === "na" || (k === "examen" && !["pendiente", "aprobado"].includes(v))) return;
    const despues = hechoPaso(e, k) ? "pendiente" : valorListo(k);
    aplicar([{ est: e, k, antes: v, despues }], `${despues === "pendiente" ? "Quitado" : "Marcado"}: ${cortoTabla(k)} · ${primerNombre(nombre(e))}`);
  }
  function abrirCol(k) {
    setCol(k);
    setMarcas(Object.fromEntries(enCurso.map((e) => [e.id, leTocaPaso(e, c, k) && valorPaso(e, k) === "pendiente"])));
  }
  async function marcarCol() {
    const k = col;
    const cambios = enCurso.filter((e) => marcas[e.id] && leTocaPaso(e, c, k) && valorPaso(e, k) === "pendiente").map((e) => ({ est: e, k, antes: valorPaso(e, k), despues: valorListo(k) }));
    setCol(null);
    await aplicar(cambios, `${cortoTabla(k)}: marcado a ${cambios.length} estudiante${cambios.length === 1 ? "" : "s"}`);
  }
  async function deshacer() {
    const cambios = [];
    for (const x of ultimo.cambios) {
      const est = db.estudiantes.find((y) => y.id === x.id);
      if (est && valorPaso(est, x.k) === x.despues) cambios.push({ est, k: x.k, antes: x.despues, despues: x.antes });
    }
    if (await ops.marcarEnGrupo(armar(db, cambios, true))) setUltimo(null);
  }

  return (
    <div className="ce-tp">
      {/* V123 (maqueta V144, "10. C y control del curso"): el título y las
          pestañas pegadas a la tabla. */}
      <div className="ce-tp-cab">
        <b>Control del curso</b>
      </div>
      {grupos.length > 1 && (
        <div className="ce-tp-pest" role="tablist">
          {grupos.map((x, i) => (
            <button key={x.t} type="button" role="tab" aria-selected={i === Math.min(gi, grupos.length - 1)} className={i === Math.min(gi, grupos.length - 1) ? "sel" : ""} onClick={() => (setGi(i), setCol(null))}>
              {x.t}
            </button>
          ))}
        </div>
      )}
      <div className="ce-tp-wrap">
        <table className="ce-tp-t">
          <thead>
            <tr>
              <th>Estudiante</th>
              {g.ks.map((k) => {
                const toca = enCurso.filter((e) => leTocaPaso(e, c, k));
                const n = toca.filter((e) => hechoPaso(e, k)).length;
                return (
                  <th key={k}>
                    <button type="button" className={col === k ? "sel" : ""} onClick={() => abrirCol(k)} disabled={guardando || n === toca.length}>
                      {cortoTabla(k)}
                      <small>
                        {n} de {toca.length}
                      </small>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {enCurso.map((e) => (
              <tr key={e.id}>
                <td title={nombre(e)}>{nombre(e)}</td>
                {g.ks.map((k) => {
                  if (!leTocaPaso(e, c, k)) return <td key={k} className="no">—</td>;
                  const v = valorPaso(e, k);
                  if (v === "na") return <td key={k} className="no">N/A</td>;
                  if (k === "examen" && !["pendiente", "aprobado"].includes(v)) return <td key={k} className="no">{nombreExamen(v)}</td>;
                  const ok = hechoPaso(e, k);
                  return (
                    <td key={k}>
                      <button type="button" className={`ce-tp-c${ok ? " ok" : ""}`} aria-label={`${cortoTabla(k)} de ${nombre(e)}: ${ok ? "listo" : "pendiente"}`} disabled={guardando} onClick={() => tocarCelda(e, k)}>
                        {ok && <IconCheck size={14} />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {col && (
        <div className="ce-gp-panel ce-tp-conf">
          <h3>{cortoTabla(col)}: ¿a quiénes?</h3>
          <div className="hint-text" style={{ marginTop: 2 }}>
            Ya vienen marcados los que lo tienen pendiente. Quita al que no.
          </div>
          {enCurso
            .filter((e) => leTocaPaso(e, c, col))
            .map((e) => {
              const ya = valorPaso(e, col) !== "pendiente";
              return (
                <label key={e.id} className={`ce-gp-marca${ya ? " off" : ""}`}>
                  <input type="checkbox" checked={ya || !!marcas[e.id]} disabled={ya} onChange={(ev) => setMarcas({ ...marcas, [e.id]: ev.target.checked })} />
                  <span>{nombre(e)}</span>
                  {ya && <span className="ya">{hechoPaso(e, col) ? "Ya lo tiene" : "En su ficha"}</span>}
                </label>
              );
            })}
          <div className="ce-gp-pie">
            <button type="button" className="btn ce-gp-boton" disabled={guardando || !enCurso.some((e) => marcas[e.id])} onClick={marcarCol}>
              {guardando ? "Guardando…" : `Marcar ${cortoTabla(col)}`}
            </button>
            <button type="button" className="btn secondary" onClick={() => setCol(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {ultimo && (
        <div className="ce-gp-hecho">
          <span>{ultimo.texto}</span>
          <span className="ce-gp-hecho-acc">
            <button type="button" className="ce-gp-deshacer" onClick={deshacer}>
              Deshacer
            </button>
            <button type="button" className="ce-gp-cerrar" aria-label="Cerrar" onClick={() => setUltimo(null)}>
              <IconX size={16} />
            </button>
          </span>
        </div>
      )}
      <div className="hint-text" style={{ margin: "6px 0 0" }}>
        Toca el nombre de un paso para marcarlo a varios, o un círculo para marcar o quitar a uno.
      </div>
    </div>
  );
}
