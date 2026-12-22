"use client";

import LoadingLogo from "@/components/LoadingLogo";
import { useEffect, useState } from "react";
import { Buscar, IconoWA } from "@/components/viajes/Piezas";
import { IconHistory, IconPlus, IconCatalog, IconEdit, IconChart, IconLink, IconUsers, IconMail, IconCheck } from "@/components/icons";
import { listoParaAlmacen, pagoInstructorPendiente, debe, pagoListo, rd, avance, faltaDe, fechaCorta, hoyISO, nombreEtapa, soloDigitos, fechasDe, fechaCursoCorta, ocupados, quedan, linkWhatsApp, leTocaPaso, hechoPaso, cierreCurso } from "@/lib/estudiantes/modelo";
import { nuevoId, filaABitacora } from "@/lib/estudiantes/datos";
import CompartirLink, { svgQr, urlCompleta, VentanaQr } from "@/components/CompartirLink";
import MenuMas from "@/components/MenuMas";
import { sumarDias, fechaLarga, formatoCel } from "@/lib/viajes/modelo";
import { urlPrincipal } from "@/lib/direccion";
import InteresadosCurso, { interesadosDeCurso } from "./InteresadosCurso";
import { ElegirCurso } from "./Interesados";
import QrEntrega from "./QrEntrega";
import { TablaPasos } from "./PasosGrupo";
import Seguimiento from "./Seguimiento";
import { itinerarioDe } from "@/lib/estudiantes/itinerario";
import { pideCertificado } from "@/lib/estudiantes/declaracion";
import { PedirPresupuesto, PedidosGuardados, DestinosPresupuesto } from "./PresupuestoHoja";
import { ConfirmarItinerario, TarjetaItinerario } from "./Itinerario";
import { esOwd, esNitrox, owdDeNitrox, nitroxDeOwd } from "@/lib/estudiantes/junto";
import { createClient } from "@/lib/supabase/client";
import SeccionColapsable from "@/components/SeccionColapsable";
import CorreosAlmacen from "@/app/admin/usuarios/correos-almacen-client";
import OpcionesCursos from "./OpcionesCursos";

// Pantallas de Control Estudiantes: Inicio, la lista, Más y la Bitácora.

export const cursoDe = (db, est) => db.cursos.find((c) => c.id === est.cursoId) || db.cursos.find((c) => c.nombre === est.curso) || null;
export const buzoDe = (db, est) => db.buzos.find((b) => b.id === est.buzoId) || { nombre: "—" };
// V101 (maqueta V105, "75. sí", "76. B"): el Nitrox que va con el Open Water
// (un día más de teoría, por cuadrar). Ver lib/estudiantes/junto.js.
const nombreCursoDe = (db) => (e) => cursoDe(db, e)?.nombre || e.curso;
export const nitroxJuntoDe = (db, est) => nitroxDeOwd(db.estudiantes, est, nombreCursoDe(db));
export const owdJuntoDe = (db, est) => owdDeNitrox(db.estudiantes, est, nombreCursoDe(db));
// En el itinerario de un Open Water sale la teoría de Nitrox si el Catálogo tiene Nitrox.
export const llevaTeoriaNitrox = (db, c) => esOwd(c?.nombre) && (db.cursos || []).some((x) => esNitrox(x.nombre) && x.activo !== false);

const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : 0);

export function copiarLink(ruta, avisar, texto) {
  const url = urlPrincipal(ruta);
  try {
    navigator.clipboard
      .writeText(url)
      .then(() => avisar(texto))
      .catch(() => avisar(url));
  } catch {
    avisar(url);
  }
}

// "Pend Recibir en almacén", "Pendiente Procesar" y "Pendiente Notificar"
// del sheet, como cuadros con cuántos hay en cada paso.
export const FILTROS = [
  { k: "curso", t: "En curso", f: (e) => e.estado === "curso" },
  // V55: antes "Para el almacén" ("78. Cambiar 'listos para el almacén' por 'Listo para procesar'").
  { k: "para-almacen", t: "Listo para procesar", f: (e, db) => listoParaAlmacen(e, cursoDe(db, e)) },
  { k: "almacen", t: "Pendiente procesar", f: (e) => e.estado === "almacen" },
  { k: "por-avisar", t: "Por avisar", f: (e) => e.estado === "certificacion" },
  { k: "pago-instructor", t: "Pago al instructor", f: (e) => pagoInstructorPendiente(e) },
  { k: "debe", t: "Deben", f: (e) => e.estado !== "cancelado" && debe(e) > 0 },
  // V55: la lista de espera (curso sin fecha o fecha llena, "65").
  { k: "espera", t: "Sin fecha", f: (e) => e.estado === "espera" },
  // V55: sin "Por recoger" ("87"); los que quedaron en "avisado" de antes cuentan como terminados.
  { k: "terminados", t: "Terminados", f: (e) => e.estado === "entregada" || e.estado === "avisado" },
  { k: "cancelados", t: "Cancelados", f: (e) => e.estado === "cancelado" },
];

export function FilaEstudiante({ db, est, ir, p }) {
  const b = buzoDe(db, est);
  const c = cursoDe(db, est);
  const a = avance(est, c);
  const falta = est.estado === "curso" ? faltaDe(est, c) : [];
  const d = debe(est);
  return (
    <button className="ce-est" onClick={() => ir(`estudiante:${est.id}`)}>
      <div className="ce-est-t">
        <b>{b.nombre}</b>
        <span className="ce-chip curso">
          {est.curso}
          {est.escuela && est.escuela !== "SNSI" ? ` · ${est.escuela}` : ""}
        </span>
      </div>
      <div className="ce-est-m">
        {[est.instructor, est.fechaInicio ? `${est.fechaInicio > hoyISO() ? "empieza" : "empezó"} el ${fechaCorta(est.fechaInicio)}` : ""].filter(Boolean).join(" · ")}
        {est.estado === "curso" ? (falta.length ? ` · falta ${falta.slice(0, 3).join(", ")}${falta.length > 3 ? "…" : ""}` : " · listo para procesar") : ` · ${nombreEtapa(est.estado)}`}
        {d > 0 && p?.montos !== false && <span className="ce-debe"> · debe {rd(d)}</span>}
      </div>
      {est.estado === "curso" && (
        <div className="ce-barra">
          <i style={{ width: `${a.pct}%` }} />
        </div>
      )}
    </button>
  );
}

// V59 ("158"): la tarjeta de un curso abierto, con la fecha grande y cuántos
// estudiantes tiene. Sale en Inicio (Próximos cursos) y en Cursos.
const MES3 = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export function TarjetaCurso({ db, f, onClick, abierta }) {
  const c = db.cursos.find((x) => x.id === f.cursoId);
  const k = db.estudiantes.filter((e) => e.fechaId === f.id && e.estado !== "cancelado").length;
  const [, m, d] = f.inicio.split("-").map(Number);
  return (
    <button type="button" className={`ce-tcurso${abierta ? " sel" : ""}`} onClick={onClick} aria-expanded={abierta}>
      <span className="ce-fcaja">
        <small>lun</small>
        <b>{d}</b>
        <small>{MES3[m - 1]}</small>
      </span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <b className="ce-tcurso-n">{c?.nombre || "Curso"}</b>
        <span className="hint-text" style={{ display: "block", margin: 0 }}>
          {f.inicio < hoyISO() ? "Empezó" : "Empieza"} el {fechaCursoCorta(f.inicio)} {f.inicio.slice(0, 4)}
          {f.instructor ? ` · ${f.instructor}` : ""}
          {f.cupo ? ` · cupo ${f.cupo}` : ""}
          {f.nota ? ` · ${f.nota}` : ""}
        </span>
        {/* V110: ya no sale "Itinerario sin confirmar" (se confirma al crear el curso). */}
        {/* V124 ("8. ok"): ya se puede cerrar. */}
        {f.conCierre && !f.cerradoEn && cierreCurso(db, f, c).listo && <span className="ce-av v ce-tcurso-listo">Todo listo · se puede cerrar</span>}
      </span>
      <span className="ce-tcurso-k">
        <b>{k}</b>
        <small>estudiante{k === 1 ? "" : "s"}</small>
      </span>
    </button>
  );
}

// V60 -- "170" y la nota del 2-nov ("si le doy click al curso... debería
// abrirle el curso directo"): la página del curso, con sus datos, sus
// estudiantes y la gente en lista de espera para ese curso.
export function DetalleCurso({ db, p, yo, ops, ir, avisar, fechaId, avisarDeEntrada = false }) {
  const [form, setForm] = useState(null);
  // V62 ("242. ok", maqueta V62): como la página de un buceo. Arriba la
  // fecha grande; una tarjeta con el cupo, quién pagó y quién debe; los
  // botones en una fila (Compartir link, Editar y ⋯) y las pestañas
  // Estudiantes, Lista de espera y Datos.
  // V79 (maqueta V79, "1. B. Quitemos 'lista de espera'"): la pestaña "Lista
  // de espera" pasa a ser "Interesados": los que ya llenaron sus datos y
  // esperan cupo (lo que salía antes) y, debajo, los interesados de ese
  // curso, con el botón para avisarles por correo.
  const [tab, setTab] = useState(avisarDeEntrada ? "interesados" : "estudiantes");
  // V123 (maqueta V144, "8. ok"): al tocar un aviso, la lista enseña solo a esos.
  const [filtro, setFiltro] = useState(null); // null | "debe" | "record" | "gorra"
  // V91 (maqueta v92, aprobada): "Pedir otro presupuesto" y el QR del instructor.
  // V98 (maqueta V99): el pedido del presupuesto ("nuevo" | "otro" | false).
  const [pedir, setPedir] = useState(false);
  const [qr, setQr] = useState(false);
  // V122 (maqueta V134): el QR del link de registro, desde el menú ···.
  const [qrLink, setQrLink] = useState(false);
  const f = (db.fechas || []).find((x) => x.id === fechaId);
  // V113: "Deshacer" sale 2 minutos después de "Marcar como recibido".
  const VENTANA_DESHACER = 2 * 60 * 1000;
  // La hora del servidor y la del aparato pueden no cuadrar: si se marcó desde
  // aquí, cuenta desde el toque.
  const [marcadoAqui, setMarcadoAqui] = useState(0);
  const recibidoEn = f?.presupuestoRealizadoEn ? Math.max(new Date(f.presupuestoRealizadoEn).getTime(), marcadoAqui) : 0;
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!recibidoEn || Date.now() - recibidoEn > VENTANA_DESHACER) return;
    setAhora(Date.now());
    const t = setInterval(() => setAhora(Date.now()), 5000);
    return () => clearInterval(t);
  }, [recibidoEn, VENTANA_DESHACER]);
  const puedeDeshacer = !!recibidoEn && !f?.presupuestoEntregadoEn && ahora - recibidoEn <= VENTANA_DESHACER;
  const atras = (
    <a className="back-link" onClick={() => ir("cursos")} style={{ cursor: "pointer" }}>
      ← Cursos
    </a>
  );
  if (!f)
    return (
      <>
        {atras}
        <div className="card hint-text">Este curso ya no está.</div>
      </>
    );
  const c = db.cursos.find((x) => x.id === f.cursoId);
  const porNombre = (a, b) => buzoDe(db, a).nombre.localeCompare(buzoDe(db, b).nombre);
  const gente = db.estudiantes.filter((e) => e.fechaId === f.id && e.estado !== "cancelado").sort(porNombre);
  const espera = db.estudiantes.filter((e) => e.estado === "espera" && cursoDe(db, e)?.id === f.cursoId).sort(porNombre);
  const intsCurso = interesadosDeCurso(db, c?.nombre);
  const q = quedan(db, f);
  const hayCupo = q !== 0;
  const deben = gente.filter((e) => debe(e) > 0).length;
  // V112 ("183. a"): los que todavía no han subido su foto o su cédula.
  const sinDocs = gente.filter((e) => {
    const b = buzoDe(db, e);
    return !b.foto || !b.docFoto;
  });
  // V88 (maqueta V88, aprobada): gorras de OWD = las marcadas como entregadas en la ficha.
  const esOWD = /^open water diver$/i.test(String(c?.nombre || "").trim());
  const gorrasListas = gente.filter((e) => e.pasos?.gorra === "listo").length;
  const conNitrox = esOWD ? gente.filter((e) => nitroxJuntoDe(db, e)).length : 0;
  const [, m, d] = f.inicio.split("-").map(Number);
  const fin = sumarDias(f.inicio, 6);
  const pasar = (e) =>
    ops.cambiarEst(
      e,
      { estado: "curso", fechaId: f.id, fechaInicio: f.inicio, ...(e.instructor ? {} : f.instructor ? { instructor: f.instructor } : {}) },
      `Lo pasó a una fecha: ${buzoDe(db, e).nombre}`,
      "Lista de espera",
      fechaCursoCorta(f.inicio)
    );
  const abrirEditar = () => setForm({ id: f.id, cursoId: f.cursoId, inicio: f.inicio, cupo: f.cupo == null ? "" : String(f.cupo), instructor: f.instructor, nota: f.nota, linkGrupo: f.linkGrupo || "" });
  async function borrar() {
    const k = gente.length;
    if (!window.confirm(k > 0 ? `Este curso tiene ${k} estudiante${k === 1 ? "" : "s"}. Ya no van a salir en el curso (quedan cancelados, con su ficha en la base). ¿Borrarlo?` : "¿Borrar este curso?")) return;
    const ok = await ops.borrarFecha({ id: f.id, inicio: f.inicio }, c);
    if (ok !== false) ir("cursos");
  }
  // V122 (maqueta V136, fotos 1 y 2): cómo va el presupuesto, primero en la línea.
  const necesitaQr = c?.info?.qr_instructor !== false;
  const presAv = !f.presupuestoPedidoEn
    ? { t: "Pendiente solicitar presupuesto", c: "a" }
    : !f.presupuestoRealizadoEn
      ? { t: "Presupuesto solicitado", c: "" }
      : necesitaQr && !f.presupuestoEntregadoEn
        ? { t: "Presupuesto por entregar", c: "a" }
        : { t: necesitaQr ? "Presupuesto entregado" : "Presupuesto recibido", c: "v" };
  // Los que todavía no tienen el récord de entrenamiento (en el paso 1).
  const sinRecord = gente.filter((e) => e.estado === "curso" && leTocaPaso(e, c, "record") && !hechoPaso(e, "record"));
  // V123 (nota 12-dic: "también debe de salir que hace falta entregar gorra").
  const sinGorra = gente.filter((e) => e.estado === "curso" && leTocaPaso(e, c, "gorra") && !hechoPaso(e, "gorra"));
  const FILTROS_CURSO = {
    debe: { t: "Solo los que deben pago", f: (e) => debe(e) > 0 },
    record: { t: "Solo los que tienen el récord de entrenamiento pendiente", f: (e) => sinRecord.includes(e) },
    gorra: { t: "Solo los que no tienen la gorra", f: (e) => sinGorra.includes(e) },
  };
  const verFiltro = (k) => {
    setTab("estudiantes");
    setFiltro((x) => (x === k ? null : k));
  };
  const genteLista = filtro && FILTROS_CURSO[filtro] ? gente.filter(FILTROS_CURSO[filtro].f) : gente;
  const rutaLink = `/estudiante?curso=${encodeURIComponent(f.id)}`;
  function copiarLink() {
    const url = urlCompleta(rutaLink);
    try {
      navigator.clipboard
        .writeText(url)
        .then(() => avisar("Link copiado"))
        .catch(() => avisar(url));
    } catch {
      avisar(url);
    }
  }
  // V123 (nota 12-dic: "Pon interesados al lado de info").
  const tabs = [
    { k: "estudiantes", t: "Estudiantes", n: gente.length },
    { k: "itinerario", t: "Itinerario" },
    { k: "presupuesto", t: "Presupuesto", punto: presAv.c === "a" },
    { k: "interesados", t: "Interesados", n: espera.length + intsCurso.length },
    // V113: "cambia datos por 'info de curso'". V122: "Info".
    { k: "datos", t: "Info" },
  ];
  return (
    <>
      {atras}
      <div className="pg-cab">
        <span className="ce-fcaja">
          <small>{["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][new Date(f.inicio + "T12:00:00").getDay()]}</small>
          <b>{d}</b>
          <small>{MES3[m - 1]}</small>
        </span>
        <div style={{ minWidth: 0 }}>
          <h1 className="page-title">{c?.nombre || "Curso"}</h1>
          <div className="hint-text">
            {/* V123 (nota 12-dic: "Quita 'del lun 14 dic al dom 20 dic'. Para que se vea menos cargado"). */}
            {f.instructor || "Instructor por definir"}
          </div>
        </div>
        {/* V122 (maqueta V134, A): Compartir link, Editar y lo demás, en ···. */}
        <span className="ce-cab-mas">
          <MenuMas
            opciones={[
              { t: "Copiar link de registro", d: "El link de este curso, para pegarlo donde quieras.", onClick: copiarLink },
              { t: "Código QR del link", d: "Para imprimir y ponerlo en la tienda.", onClick: () => setQrLink(true) },
              p.cursos_editar && { t: "Editar", d: "Fecha, cupo, instructor, nota y grupo de WhatsApp.", onClick: () => (form ? setForm(null) : abrirEditar()) },
              { t: "Ver en el calendario", d: "Los cursos y los buceos de la semana.", onClick: () => ir("calendario") },
              p.cursos_borrar && { t: "Borrar este curso", d: gente.length ? "Sus estudiantes ya no salen en el curso (quedan en la base)." : "No tiene estudiantes.", onClick: borrar, peligro: true },
            ]}
          />
        </span>
      </div>

      {/* V122 (maqueta V134, "vamos con el A"; V136): la línea de avisos. El
          presupuesto va primero; cada aviso lleva a su pestaña. */}
      {/* V124 (maquetas V157/V158, "8. ok"): cerrar el curso cuando ya está todo
          listo; cerrado, sale de "Cursos abiertos" y queda en Más › Historial de cursos. */}
      {f.conCierre &&
        (f.cerradoEn ? (
          <div className="ce-cierre cerrado">
            Curso cerrado el {fechaCursoCorta(new Date(new Date(f.cerradoEn).getTime() - 4 * 3600000).toISOString().slice(0, 10))}
            {f.cerradoPor ? ` por ${f.cerradoPor}` : ""}.
            {p.cerrar && (
              <button type="button" className="btn secondary vj-mini" onClick={() => window.confirm("¿Reabrir este curso? Vuelve a salir en Cursos abiertos.") && ops.cerrarFecha(f, false, c?.nombre)}>
                Reabrir
              </button>
            )}
          </div>
        ) : (
          f.inicio <= hoyISO() &&
          (() => {
            const ci = cierreCurso(db, f, c);
            return ci.listo ? (
              <div className="ce-cierre listo">
                <span>
                  <b>Todo listo:</b> todos procesados, pago al instructor y presupuesto entregado.
                </span>
                {p.cerrar && (
                  <button type="button" className="btn btn-primary vj-mini" onClick={() => window.confirm("¿Cerrar este curso? Sale de Cursos abiertos y queda en Más › Historial de cursos.") && ops.cerrarFecha(f, true, c?.nombre)}>
                    Cerrar curso
                  </button>
                )}
              </div>
            ) : (
              <div className="ce-cierre">Para cerrar el curso falta: {ci.falta.join(", ")}.</div>
            );
          })()
        ))}
      <div className="ce-linea">
        {/* V123 (maqueta V144, "8. ok"): los cupos pasan a Info; cada aviso lleva ›
            y, menos el presupuesto, deja en la lista solo a esos estudiantes. */}
        {/* V124 (nota 13-dic: "Al momento de que se entrega el presupuesto, puede
            borrarse de arriba"): ya entregado (o recibido, si no lleva QR), solo
            se ve dentro de la pestaña Presupuesto. */}
        {presAv.c !== "v" && (
          <button type="button" className={`ce-av ${presAv.c}`} onClick={() => setTab("presupuesto")}>
            {presAv.t} ›
          </button>
        )}
        {p.montos && deben > 0 && (
          <button type="button" className={`ce-av r${filtro === "debe" ? " sel" : ""}`} aria-pressed={filtro === "debe"} onClick={() => verFiltro("debe")}>
            {deben} {deben === 1 ? "debe" : "deben"} pago ›
          </button>
        )}
        {sinRecord.length > 0 && (
          <button type="button" className={`ce-av a${filtro === "record" ? " sel" : ""}`} aria-pressed={filtro === "record"} onClick={() => verFiltro("record")}>
            {sinRecord.length} récord de entrenamiento pendiente ›
          </button>
        )}
        {sinGorra.length > 0 && (
          <button type="button" className={`ce-av a${filtro === "gorra" ? " sel" : ""}`} aria-pressed={filtro === "gorra"} onClick={() => verFiltro("gorra")}>
            {sinGorra.length} sin gorra ›
          </button>
        )}
      </div>
      {form && (
        <div className="card">
          <FormCurso db={db} form={form} setForm={setForm} yo={yo} ops={ops} avisar={avisar} />
        </div>
      )}
      {qrLink && <VentanaQr url={urlCompleta(rutaLink)} titulo={`Regístrate: ${c?.nombre || "curso"}`} onCerrar={() => setQrLink(false)} />}

      <div className="vj-tabs ce-tabs-curso">
        {tabs.map((t) => (
          <button key={t.k} className={`vj-tab${tab === t.k ? " sel" : ""}`} onClick={() => setTab(t.k)}>
            {t.t}
            {t.n != null && <span className="pg-tab-n">{t.n}</span>}
            {t.punto && <i className="ce-tab-punto" aria-label="Hay algo que hacer" />}
          </button>
        ))}
      </div>

      {/* V100 (maqueta V102): el itinerario de este curso; V122: en su pestaña. */}
      {tab === "itinerario" && (
        <TarjetaItinerario f={f} c={c} ops={ops} puede={p.itinerario} abiertaInicial nitrox={llevaTeoriaNitrox(db, c)} gente={gente.map((e) => ({ id: e.id, nombre: buzoDe(db, e).nombre, cel: buzoDe(db, e).cel }))} />
      )}
      {tab === "itinerario" && f.conItinerario !== false && !(itinerarioDe(f, c) || []).length && <div className="card hint-text">Este curso no tiene itinerario. Se arma en Catálogo de cursos › el curso › Editar.</div>}

      {/* V111 / V122: el presupuesto, en su pestaña. */}
      {tab === "presupuesto" && (
      <div className="card ce-res-pres">
        <div className="pg-res-top">
          <b>Presupuesto</b>
          {f.presupuestoRealizadoEn ? (
            <span>Recibido el {fechaCursoCorta(String(f.presupuestoRealizadoEn).slice(0, 10))}</span>
          ) : f.presupuestoPedidoEn ? (
            <span>Pedido el {fechaCursoCorta(String(f.presupuestoPedidoEn).slice(0, 10))}</span>
          ) : (
            <span>Sin pedir</span>
          )}
        </div>
        {/* V98 (maqueta V99, "30. sí"): lo que se pidió queda guardado aquí, con su detalle. */}
        <PedidosGuardados f={f} extra={esOWD ? `Gorras: ${gorrasListas} de ${gente.length}` : ""} />
        {/* V124 (nota 13-dic, "1. sí"): "Enviar" en vez de "Mandar", y a qué correos va. */}
        {/* V124 (maqueta V156, "11. ok"): los botones, con el permiso "Presupuesto". */}
        {p.presupuesto && !f.presupuestoPedidoEn && !pedir && (
          <>
            <button className="btn btn-primary vj-btn" style={{ marginTop: 8 }} onClick={() => setPedir("nuevo")}>
              Enviar correo de presupuesto
            </button>
            <DestinosPresupuesto ir={ir} puedeCambiar={p.correos} />
          </>
        )}
        {pedir && <PedirPresupuesto f={f} c={c} inscritos={gente.filter((e) => e.estado !== "espera").length} otro={pedir === "otro"} ops={ops} alCerrar={() => setPedir(false)} ir={ir} puedeCambiar={p.correos} />}
        {p.presupuesto && f.presupuestoPedidoEn && !f.presupuestoRealizadoEn && (
          <button className="btn btn-primary vj-btn" style={{ marginTop: 8 }} onClick={async () => { if ((await ops.marcarPresupuesto(f, c?.nombre)) !== false) setMarcadoAqui(Date.now()); }}>
            {/* V110 (pedido explícito): "realizado" pasa a "recibido". */}
            Marcar como recibido
          </button>
        )}
        {/* V91 (maqueta v92, aprobada): el QR que confirma que el instructor recibió el presupuesto. */}
        {f.presupuestoRealizadoEn && c?.info?.qr_instructor !== false && (
          f.presupuestoEntregadoEn ? (
            <div className="hint-text" style={{ marginTop: 8 }}>
              Entregado al instructor el {fechaCursoCorta(String(f.presupuestoEntregadoEn).slice(0, 10))}
            </div>
          ) : (
            p.presupuesto && (
              <button className="btn btn-primary vj-btn" style={{ marginTop: 8 }} onClick={() => setQr(true)}>
                Entregar al instructor (QR)
              </button>
            )
          )
        )}
        {/* V113: "Deshacer" chiquito por si se marcó sin querer (2 minutos). */}
        {p.presupuesto && puedeDeshacer && (
          <div style={{ marginTop: 8 }}>
            <button type="button" className="ce-ph-link ce-deshacer" onClick={() => ops.desmarcarPresupuesto(f, c?.nombre)}>
              Deshacer
            </button>
          </div>
        )}
        {/* V110 (pedido explícito): se quitó "Pedir otro presupuesto" (V91). */}
        {esOWD && !(f.presupuestoDetalle || []).length && (
          <div className="hint-text" style={{ marginTop: 8 }}>
            Gorras: {gorrasListas} de {gente.length} entregadas
          </div>
        )}
        {qr && <QrEntrega fechaId={f.id} curso={c?.nombre} fecha={`${fechaCursoCorta(f.inicio)}`} ops={ops} onCerrar={() => setQr(false)} />}
      </div>
      )}

      {tab === "estudiantes" && (
        <>
          {/* V95: marcar pasos a varios a la vez. V122 (maqueta V136/V137, "opción 2"):
              la tabla de pasos, debajo de la lista. */}
          {/* V101 (maqueta V105): cuántos agregaron Nitrox (su teoría la cuadran con el instructor). */}
          {conNitrox > 0 && (
            <div className="hint-text" style={{ margin: "0 0 8px" }}>
              {conNitrox} con Nitrox · Teoría Nitrox por cuadrar con el instructor
            </div>
          )}
          {filtro && FILTROS_CURSO[filtro] && (
            <div className="ce-filtro-curso">
              <span>{FILTROS_CURSO[filtro].t}</span>
              <button type="button" onClick={() => setFiltro(null)}>
                Ver todos
              </button>
            </div>
          )}
          {gente.length > 0 ? (
            <div className="card vj-lista">
              {genteLista.map((e) => (
                <FilaDeCurso key={e.id} db={db} est={e} ir={ir} p={p} nitrox={!!nitroxJuntoDe(db, e)} />
              ))}
              {!genteLista.length && <div className="hint-text" style={{ padding: "10px 12px", margin: 0 }}>Ya no queda nadie aquí.</div>}
            </div>
          ) : (
            <div className="card hint-text" style={{ margin: 0 }}>
              Todavía no tiene estudiantes. Envíales el link de registro o avísales a los interesados.
            </div>
          )}
          {(p.clases || p.entregas) && <TablaPasos db={db} c={c} gente={gente} ops={ops} p={p} />}
        </>
      )}

      {tab === "interesados" && (
        <>
          {espera.length > 0 && <div className="hint-text" style={{ marginTop: 0 }}>Ya llenaron sus datos y esperan un cupo:</div>}
          {espera.length > 0 && (
            <div className="card vj-lista">
              {espera.map((e) => (
                <div key={e.id} className="pg-fila-espera">
                  <FilaDeCurso db={db} est={e} ir={ir} espera p={p} />
                  {p.cambiar && hayCupo && (
                    <button className="btn secondary vj-mini" onClick={() => pasar(e)}>
                      Pasarlo a este curso
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {espera.length > 0 && !hayCupo && <div className="hint-text">Este curso está lleno.</div>}
          {(intsCurso.length > 0 || !espera.length) && <InteresadosCurso db={db} p={p} yo={yo} ops={ops} ir={ir} avisar={avisar} f={f} c={c} elegirDeEntrada={avisarDeEntrada} />}
        </>
      )}

      {tab === "datos" && (
        <div className="card ce-curso-datos">
          <div className="vj-dato">
            <span>Empieza</span>
            <b>
              {fechaCursoCorta(f.inicio)} {f.inicio.slice(0, 4)}
            </b>
          </div>
          <div className="vj-dato">
            <span>Termina</span>
            <b>
              {fechaCursoCorta(fin)} {fin.slice(0, 4)}
            </b>
          </div>
          <div className="vj-dato">
            <span>Instructor</span>
            <b>{f.instructor || "Por definir"}</b>
          </div>
          {/* V123 (nota 12-dic: "Quiero que 1 de 2 cupos salga en info"). */}
          <div className="vj-dato">
            <span>Cupos</span>
            <b>{f.cupo == null ? `${gente.length} estudiante${gente.length === 1 ? "" : "s"} · sin límite` : `${gente.length} de ${f.cupo}`}</b>
          </div>
          {f.nota && (
            <div className="vj-dato">
              <span>Nota</span>
              <b>{f.nota}</b>
            </div>
          )}
        </div>
      )}
      {/* V124 (maqueta V156, "4": "una bitácora de cada curso solamente a mí"). */}
      {tab === "datos" && yo?.esTitular && <BitacoraCurso db={db} f={f} c={c} />}
    </>
  );
}

// V124 (maqueta V156, "4": "para poder ver cada movimiento que se haga dentro del
// curso. Ya sea pedir el presupuesto, cuando se recibió, cuando se pidió. Ver
// también qué estudiante se actualiza y cuándo. Todo quiero."): solo el Titular.
// Lo de sus estudiantes (por el estudiante) y lo del curso (fecha_id,
// migration_117; desde la V124). La entrega del presupuesto con el QR no pasa por
// la bitácora: sale de la fecha guardada en el curso.
function BitacoraCurso({ db, f, c }) {
  const [filas, setFilas] = useState(null);
  const ids = db.estudiantes.filter((e) => e.fechaId === f.id).map((e) => e.id);
  const clave = ids.join(",");
  useEffect(() => {
    let vivo = true;
    const s = createClient();
    Promise.all([
      ids.length ? s.from("est_bitacora").select("*").in("estudiante_id", ids).order("creado_en", { ascending: false }).limit(400) : Promise.resolve({ data: [] }),
      s.from("est_bitacora").select("*").eq("fecha_id", f.id).order("creado_en", { ascending: false }).limit(200),
    ]).then(([a, b]) => {
      if (!vivo) return;
      const todas = [...(a.data || []), ...(b.error ? [] : b.data || [])].map(filaABitacora);
      const unicas = [...new Map(todas.map((x) => [x.id, x])).values()];
      if (f.presupuestoEntregadoEn) unicas.push({ id: "entrega", quien: f.presupuestoEntregadoInfo?.nombre || "El instructor", texto: "Recibió el presupuesto (con el QR)", cuando: f.presupuestoEntregadoEn });
      setFilas(unicas.sort((x, y) => String(y.cuando).localeCompare(String(x.cuando))));
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.id, clave, f.presupuestoEntregadoEn]);
  const nombreDe = (id) => db.buzos.find((b) => b.id === db.estudiantes.find((e) => e.id === id)?.buzoId)?.nombre || "";
  const cuando = (iso) => new Date(iso).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div className="card ce-bit-curso">
      <b>Bitácora del curso</b> <span className="hint-text">(solo tú)</span>
      {filas === null ? (
        <LoadingLogo chico src="/logo-gus-estudiantes-transparente.png" />
      ) : !filas.length ? (
        <div className="hint-text">Todavía no hay nada anotado de este curso.</div>
      ) : (
        filas.map((x) => (
          <div key={x.id} className="ce-bit-fila">
            <span className="ce-bit-cuando">{cuando(x.cuando)}</span>
            <span>
              <b>{x.quien || "—"}</b>
              {x.estudianteId ? ` · ${nombreDe(x.estudianteId)}` : ""} · {x.texto}
              {(x.antes || x.despues) && (
                <small>
                  {x.antes ? `${x.antes} → ` : ""}
                  {x.despues || ""}
                </small>
              )}
            </span>
          </div>
        ))
      )}
    </div>
  );
}

// V62 ("242"): la fila de un estudiante dentro de la página del curso: el
// nombre, cómo va y, a la derecha, si pagó o cuánto debe.
function FilaDeCurso({ db, est, ir, espera, p, nitrox = false }) {
  const b = buzoDe(db, est);
  const c = cursoDe(db, est);
  const a = avance(est, c);
  const falta = est.estado === "curso" ? faltaDe(est, c) : [];
  const d = debe(est);
  // V123 (maqueta V144, "9. C"): siempre los mismos cuadritos (verde ya está,
  // amarillo falta): Récord, Gorra, Cédula, Foto y Equipo. Cédula y foto cuentan
  // si las subió o si se marcaron en la tabla. Aparte, el certificado médico.
  const enCurso = est.estado === "curso";
  const cuadritos = enCurso
    ? [
        leTocaPaso(est, c, "record") && { t: "Récord", ok: hechoPaso(est, "record") },
        leTocaPaso(est, c, "gorra") && { t: "Gorra", ok: hechoPaso(est, "gorra") },
        { t: "Cédula", ok: !!b.docFoto || hechoPaso(est, "identificacion") },
        { t: "Foto", ok: !!b.foto || hechoPaso(est, "foto") },
        leTocaPaso(est, c, "equipos") && { t: "Equipo", ok: hechoPaso(est, "equipos") },
      ].filter(Boolean)
    : [];
  const avisosEst = [
    !enCurso && !b.foto && "Falta foto",
    !enCurso && !b.docFoto && "Falta cédula",
    pideCertificado(est.etapas?.declaracion) && !est.etapas?.certMedico && "Necesita certificado médico",
  ].filter(Boolean);
  const sub = espera
    ? `Se anotó${est.creadoEn ? ` el ${fechaCorta(String(est.creadoEn).slice(0, 10))}` : ""} · esperando cupo`
    : est.estado === "curso"
      ? est.fechaInicio && est.fechaInicio > hoyISO()
        ? "Todavía no empieza"
        : falta.length
          ? `Lleva ${a.hechos} de ${a.total} · falta ${falta.slice(0, 2).join(", ")}${falta.length > 2 ? "…" : ""}`
          : "Listo para procesar"
      : nombreEtapa(est.estado);
  return (
    <button className="vj-fila pg-fila" onClick={() => ir(`estudiante:${est.id}`)}>
      <span className="vj-fila-main">
        <span className="vj-fila-nombre">
          {b.nombre}
          {nitrox && <span className="ce-chip nx" style={{ marginLeft: 6 }}>+ Nitrox</span>}
        </span>
        <span className="hint-text">{sub}</span>
        {!espera && est.estado === "curso" && (
          <span className="ce-barra">
            <i style={{ width: `${a.pct}%` }} />
          </span>
        )}
        {!espera && cuadritos.length > 0 && (
          <span className="ce-cuadritos">
            {cuadritos.map((x) => (
              <i key={x.t} className={x.ok ? "ok" : ""} title={x.ok ? `${x.t}: listo` : `${x.t}: falta`}>
                {x.t}
              </i>
            ))}
          </span>
        )}
        {/* V122 (maqueta V136): los avisos de cada estudiante. */}
        {!espera && avisosEst.length > 0 && (
          <span className="ce-avisos-est">
            {avisosEst.map((t) => (
              <i key={t}>{t}</i>
            ))}
          </span>
        )}
      </span>
      {/* V67 ("3"): sin "Ver montos", no sale lo del pago. */}
      {p?.montos === false ? null : d > 0 ? <span className="vj-chip rojo">Debe pago</span> : pagoListo(est) ? <span className="vj-chip verde">Pagado</span> : <span className="vj-chip gris">Sin precio</span>}
    </button>
  );
}

export function Inicio({ db, p, ops, ir, avisar }) {
  const n = (k) => db.estudiantes.filter((e) => FILTROS.find((f) => f.k === k).f(e, db)).length;
  const hoy = hoyISO();
  const haceUnaSemana = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const proximos = (db.fechas || [])
    .filter((f) => f.activo && f.inicio >= haceUnaSemana)
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .slice(0, 4);
  const atencion = db.estudiantes.filter((e) => e.estado === "certificacion" && diasDesde(e.etapas?.cert?.en) >= 3);
  const intNuevos = db.interesados.filter((x) => x.estado === "nuevo").length;
  const intHoy = db.interesados.filter((x) => x.recordar && x.recordar <= hoy && !["inscrito", "no"].includes(x.estado));
  const cuadros = [
    { k: "curso", t: "En curso" },
    { k: "para-almacen", t: "Listo para procesar" },
    { k: "almacen", t: "Pendiente procesar" },
    { k: "por-avisar", t: "Certificación lista, por avisar", rojo: true },
    { k: "pago-instructor", t: "Pago al instructor pendiente" },
    // V101 ("53. sí"): sin lista de espera; el cuadro sale solo si queda alguien de antes.
    ...(n("espera") > 0 ? [{ k: "espera", t: "Sin fecha" }] : []),
  ];
  return (
    <>
      <h1 className="page-title" style={{ marginBottom: 4 }}>
        Control Estudiantes
      </h1>
      {/* V85 (maqueta V85, pregunta 2: "2, a") -- arriba de todo, los
          interesados a los que les toca hoy (o ya se pasó) el "Próximo
          seguimiento". Si no hay ninguno, no sale. */}
      {p.interesados && intHoy.length > 0 && (
        <div className="ce-hoy">
          <div className="ce-hoy-t">Para escribir hoy ({intHoy.length})</div>
          {[...intHoy]
            .sort((a, b) => a.recordar.localeCompare(b.recordar))
            .map((x) => {
              const dias = Math.round((new Date(hoy + "T12:00:00") - new Date(x.recordar + "T12:00:00")) / 86400000);
              return (
                <div key={x.id} className="ce-hoy-fila">
                  <button className="ce-hoy-nombre" onClick={() => ir(`interesados:${x.id}`)}>
                    <b>{x.nombre}</b>
                    <small>
                      {[x.curso, dias <= 0 ? "le toca hoy" : dias === 1 ? "tocaba ayer" : `tocaba el ${fechaCursoCorta(x.recordar)}`].filter(Boolean).join(" · ")}
                    </small>
                  </button>
                  {x.cel && (
                    <a className="btn vj-btn ce-wa ce-hoy-wa" href={linkWhatsApp(x.cel, `Hola ${x.nombre.split(" ")[0]}, te escribimos de Gus Dive Center por el curso${x.curso ? ` de ${x.curso}` : ""}.`)} target="_blank" rel="noopener noreferrer">
                      <IconoWA on /> WhatsApp
                    </a>
                  )}
                  <button className="btn secondary vj-btn ce-hoy-abrir" onClick={() => ir(`interesados:${x.id}`)}>
                    Abrir
                  </button>
                </div>
              );
            })}
        </div>
      )}
      {/* V59 (nota 2-nov): sin "Nuevo estudiante" aquí; el link de registro pasó a Cursos.
          "158": arriba los próximos cursos; los cuadros van debajo, en "Seguimiento". */}
      {proximos.length > 0 && (
        <>
          <div className="section-title" style={{ marginTop: 8 }}>
            Próximos cursos
          </div>
          {proximos.map((f) => (
            <TarjetaCurso key={f.id} db={db} f={f} onClick={() => ir(`curso:${f.id}`)} />
          ))}
        </>
      )}
      {/* V124 (maquetas V156–V158, "13. B"): el Seguimiento es una ventana con
          pestañas y el botón de cada cosa ahí mismo; sin "Pendiente por cobrar". */}
      <div className="section-title">Seguimiento</div>
      <Seguimiento db={db} p={p} ops={ops} ir={ir} avisar={avisar} />
      {atencion.length > 0 && (
        <>
          <div className="section-title">Necesitan atención</div>
          {atencion.map((e) => (
            <button key={e.id} className="ce-est" onClick={() => ir(`estudiante:${e.id}`)}>
              <div className="ce-est-t">
                <b>{buzoDe(db, e).nombre}</b>
                <span className="ce-chip rojo">Por avisar hace {diasDesde(e.etapas?.cert?.en)} días</span>
              </div>
              <div className="ce-est-m">{e.curso} · su certificación llegó el {fechaCorta(String(e.etapas?.cert?.en || "").slice(0, 10))}</div>
            </button>
          ))}
        </>
      )}
      {db.estudiantes.length === 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <b>Todavía no hay estudiantes.</b>
          <div className="hint-text" style={{ marginTop: 4 }}>
            Envíale el link de registro (está en Cursos), o regístralo tú desde Estudiantes.
          </div>
        </div>
      )}
    </>
  );
}

// V55 -- Cursos: donde se trabaja ("78": "esos botones que figuran en
// estudiantes deberían de estar en cursos"; maqueta-v55c). Arriba se escoge el
// curso (o Todos) y abajo en qué van. Con un curso escogido sale su tarjeta:
// precio, próximas fechas con cupos y "+ Agregar fecha".
export function Lista({ db, p, yo, ops, ir, avisar }) {
  const [abierto, setAbierto] = useState(null); // id de la fecha abierta, "sin" o "espera:<curso>"
  const [form, setForm] = useState(null); // crear o editar un curso (una fecha)
  // V79 (maqueta V79, "1. B"): apenas se crea un curso que tiene
  // interesados, pregunta si se les avisa por correo.
  const [creado, setCreado] = useState(null);
  const [inscribiendo, setInscribiendo] = useState(null); // V80: id del interesado que se va a inscribir
  const alCrear = (f, c) => {
    const ints = interesadosDeCurso(db, c.nombre);
    if (p.int_link && ints.length) setCreado({ fechaId: f.id, curso: c.nombre, inicio: f.inicio, n: ints.length, conCorreo: ints.filter((x) => x.correo).length });
  };
  // V57 -- "123": solo los cursos abiertos (cada fecha es un curso), con
  // cuántos estudiantes tiene; "+ Crear curso"; la lista de espera por curso.
  // Ya no salen los botones de todo el catálogo (eso está en Más > Base de
  // datos). V68 ("17. A"): sin "Por etapa"; los cuadros de Inicio llevan a
  // cada etapa (PorEtapa, más abajo).
  const hoy = hoyISO();
  const haceUnaSemana = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const deFecha = (f) => db.estudiantes.filter((e) => e.fechaId === f.id && e.estado !== "cancelado");
  const abiertos = (db.fechas || [])
    // V124 ("8. ok"): los cerrados se van al Historial; y se quedan mientras alguien
    // esté en curso o por procesar.
    .filter((f) => f.activo && !f.cerradoEn && (f.inicio >= haceUnaSemana || deFecha(f).some((e) => ["curso", "almacen"].includes(e.estado))))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  // V101 (maqueta V105): el Nitrox que va con un Open Water no sale aquí (ya tiene semana).
  const sinFecha = db.estudiantes.filter((e) => e.estado === "curso" && !e.fechaId && !owdJuntoDe(db, e));
  const espera = db.estudiantes.filter((e) => e.estado === "espera");
  // V76 (pedido explícito, con foto: "donde dice lista de espera poner
  // 'Interesados' y que figuren los interesados a según el curso") -- esta
  // sección se llama "Interesados" ahora; además de los estudiantes
  // esperando cupo, también salen los Interesados (de la lista de
  // Interesados, los que todavía no se resolvieron) agrupados por el curso
  // que les interesa. Se agrupa por el NOMBRE del curso (lo único que
  // comparten las dos listas: un estudiante en espera tiene cursoId, un
  // interesado solo el nombre del curso como texto).
  const nombreEsperaDe = (e) => cursoDe(db, e)?.nombre || e.curso;
  const interesadosAbiertos = (db.interesados || []).filter((x) => x.curso && !["inscrito", "no"].includes(x.estado));
  const nombresGrupo = [...new Set([...espera.map(nombreEsperaDe), ...interesadosAbiertos.map((x) => x.curso)])];
  const esperaPorCurso = nombresGrupo.map((nombre) => {
    const c = db.cursos.find((c) => c.nombre === nombre) || null;
    return {
      k: nombre,
      c,
      nombre,
      gente: espera.filter((e) => nombreEsperaDe(e) === nombre),
      interesados: interesadosAbiertos.filter((x) => x.curso === nombre),
    };
  });
  const porNombre = (a, b) => buzoDe(db, a).nombre.localeCompare(buzoDe(db, b).nombre);
  const n = (k) => `${k} estudiante${k === 1 ? "" : "s"}`;
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Cursos abiertos
        </h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {p.cursos_editar && !db.sinFechas && (
            <button className="btn btn-primary vj-btn" onClick={() => setForm({ cursoId: "", inicio: "", cupo: "", instructor: "", nota: "" })}>
              <IconPlus size={16} /> Crear curso
            </button>
          )}
          {/* V59: "quita el botón de nuevo estudiante de aquí y pon el link de registro en cursos". */}
          {/* V62 ("249"): Compartir link (copiar, WhatsApp o código QR). */}
          {/* V113 ("207. sí"): sin "Mandar por WhatsApp", igual que en la página del curso. */}
          <CompartirLink ruta="/estudiante" etiqueta="Compartir link de registro" mensaje="Hola, aquí te dejo el link para registrarte en el curso:" tituloQr="Regístrate en tu curso" avisar={avisar} sinWhatsApp />
        </div>
      </div>
      {db.sinFechas && <div className="hint-text">Falta correr el SQL de la V55 en Supabase para poder crear cursos con fecha.</div>}
      {form && !form.id && <FormCurso db={db} form={form} setForm={setForm} yo={yo} ops={ops} avisar={avisar} alCrear={alCrear} />}
      {creado && (
        <div className="ce-avisar" style={{ marginTop: 10, border: "2px solid var(--ce)" }}>
          <b>
            Curso creado: {creado.curso}, {fechaLarga(creado.inicio)}
          </b>
          <div className="ce-avisar-h">
            Hay {creado.n} interesado{creado.n === 1 ? "" : "s"} en este curso ({creado.conCorreo} con correo). ¿Les avisas ahora?
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-primary vj-btn" onClick={() => ir(`curso:${creado.fechaId}:avisar`)}>
              Ver y avisar
            </button>
            <button className="btn secondary vj-btn" onClick={() => setCreado(null)}>
              Después
            </button>
          </div>
        </div>
      )}

      {abiertos.map((f) => {
        const c = db.cursos.find((x) => x.id === f.cursoId);
        const gente = deFecha(f).sort(porNombre);
        const esta = abierto === f.id;
        return (
          <div key={f.id} className={`ce-abierto fuerte${esta ? " sel" : ""}`}>
            {/* V60 ("170", nota 2-nov): al tocar el curso se entra a él. */}
            <TarjetaCurso db={db} f={f} onClick={() => ir(`curso:${f.id}`)} />
            {esta && (
              <div className="ce-abierto-cuerpo">
                {gente.map((e) => (
                  <FilaEstudiante key={e.id} db={db} est={e} ir={ir} p={p} />
                ))}
                {!gente.length && <div className="hint-text">Todavía no tiene estudiantes.</div>}
                {p.cursos_editar &&
                  (form?.id === f.id ? (
                    <FormCurso db={db} form={form} setForm={setForm} yo={yo} ops={ops} avisar={avisar} />
                  ) : (
                    <button className="btn secondary vj-mini" style={{ marginTop: 8 }} onClick={() => setForm({ id: f.id, cursoId: f.cursoId, inicio: f.inicio, cupo: f.cupo == null ? "" : String(f.cupo), instructor: f.instructor, nota: f.nota, linkGrupo: f.linkGrupo || "" })}>
                      <IconEdit size={14} /> Editar este curso
                    </button>
                  ))}
              </div>
            )}
          </div>
        );
      })}
      {!abiertos.length && !db.sinFechas && <div className="card hint-text">No hay cursos abiertos. Toca &quot;Crear curso&quot; para abrir uno.</div>}

      {sinFecha.length > 0 && (
        <div className={`ce-abierto${abierto === "sin" ? " sel" : ""}`}>
          <button type="button" className="ce-abierto-top" onClick={() => setAbierto(abierto === "sin" ? null : "sin")}>
            <span>
              <b>En curso, sin fecha</b>
              <span className="hint-text" style={{ display: "block", margin: 0 }}>
                Anotados antes de las fechas, o con una fecha escrita a mano.
              </span>
            </span>
            <span className="ce-abierto-n">{n(sinFecha.length)}</span>
          </button>
          {abierto === "sin" && (
            <div className="ce-abierto-cuerpo">
              {sinFecha.sort(porNombre).map((e) => (
                <FilaEstudiante key={e.id} db={db} est={e} ir={ir} p={p} />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="section-title">Interesados</div>
      {esperaPorCurso.map((g) => {
        const k = `espera:${g.k}`;
        const total = g.gente.length + g.interesados.length;
        return (
          <div key={k} className={`ce-abierto${abierto === k ? " sel" : ""}`}>
            <button type="button" className="ce-abierto-top" onClick={() => setAbierto(abierto === k ? null : k)}>
              <span>
                <b>{g.nombre}</b>
              </span>
              <span className="ce-abierto-n espera">{total} interesado{total === 1 ? "" : "s"}</span>
            </button>
            {abierto === k && (
              <div className="ce-abierto-cuerpo">
                {g.gente.sort(porNombre).map((e) => (
                  <FilaEstudiante key={e.id} db={db} est={e} ir={ir} p={p} />
                ))}
                {g.interesados
                  .sort((a, b) => a.nombre.localeCompare(b.nombre))
                  .map((x) => (
                    // V80 (maqueta V81, "5. ok"): botón "Inscribir" en cada
                    // interesado (escoge el curso abierto y sigue a la
                    // inscripción); tocar el nombre abre su ficha.
                    <div key={x.id}>
                      <div className="ce-est ce-int-fila-curso" role="button" tabIndex={0} onClick={() => ir(`interesados:${x.id}`)}>
                        <div className="ce-est-t">
                          <b>{x.nombre}</b>
                          {p.int_inscribir && p.registrar ? (
                            <button className="btn vj-btn ce-int-insc ce-int-insc-mini" onClick={(e) => (e.stopPropagation(), setInscribiendo(inscribiendo === x.id ? null : x.id))}>
                              Inscribir
                            </button>
                          ) : (
                            <span className="ce-chip">Interesado</span>
                          )}
                        </div>
                        <div className="ce-est-m">{[x.fuente, x.cel ? formatoCel(x.cel) : ""].filter(Boolean).join(" · ")}</div>
                      </div>
                      {inscribiendo === x.id && <ElegirCurso db={db} x={x} modo="inscribir" ir={ir} cerrar={() => setInscribiendo(null)} alInscribir={(f) => ir(`nuevo:${x.id}:${f.id}`)} alMandar={async () => {}} avisar={avisar} />}
                    </div>
                  ))}
                {p.cursos_editar && g.c && !db.sinFechas && (
                  <button className="btn secondary vj-mini" style={{ marginTop: 8 }} onClick={() => setForm({ cursoId: g.c.id, inicio: "", cupo: "", instructor: "", nota: "" })}>
                    <IconPlus size={14} /> Crear un curso de {g.nombre}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {!esperaPorCurso.length && <div className="card hint-text">No hay interesados.</div>}
    </>
  );
}

// V68 ("17. A"): los estudiantes de una etapa. Se llega tocando un cuadro de
// "Seguimiento" en Inicio (antes era "Por etapa", abajo en Cursos).
export function PorEtapa({ db, p, ir, etapa }) {
  const fx = FILTROS.find((f) => f.k === etapa && (f.k !== "debe" || p.montos)) || FILTROS[0];
  const lista = db.estudiantes.filter((e) => fx.f(e, db)).sort((a, b) => buzoDe(db, a).nombre.localeCompare(buzoDe(db, b).nombre));
  return (
    <>
      <a className="back-link" onClick={() => ir("inicio")} style={{ cursor: "pointer" }}>
        ← Inicio
      </a>
      <h1 className="page-title">
        {fx.t} <span className="ce-etapa-n">{lista.length}</span>
      </h1>
      {lista.map((e) => (
        <FilaEstudiante key={e.id} db={db} est={e} ir={ir} p={p} />
      ))}
      {!lista.length && <div className="card hint-text">{`Nadie en "${fx.t}".`}</div>}
    </>
  );
}

// V80 (maqueta V81, "4"): escoger el lunes en que empieza un curso.
const MESES_CAL = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const isoCal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function CalendarioLunes({ valor, onChange, marcados = [] }) {
  const hoy = hoyISO();
  const [abierto, setAbierto] = useState(!valor);
  const [mes, setMes] = useState(() => {
    const [a, m] = (valor || hoy).split("-").map(Number);
    return { a, m: m - 1 };
  });
  const primero = new Date(mes.a, mes.m, 1);
  const inicio = new Date(primero);
  inicio.setDate(1 - ((primero.getDay() + 6) % 7));
  const celdas = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(inicio.getDate() + i);
    return d;
  });
  const cambiar = (n) => setMes(({ a, m }) => ({ a: m + n < 0 ? a - 1 : m + n > 11 ? a + 1 : a, m: (m + n + 12) % 12 }));
  return (
    <>
      <button type="button" className="ce-fecha-val" onClick={() => setAbierto((x) => !x)}>
        <span>{valor ? `lunes ${fechaCorta(valor)} ${valor.slice(0, 4)}` : "Escoge el lunes…"}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {abierto && (
        <div className="ce-mcal">
          <div className="ce-mcal-cab">
            <button type="button" onClick={() => cambiar(-1)} aria-label="Mes anterior">
              ‹
            </button>
            <b>
              {MESES_CAL[mes.m][0].toUpperCase() + MESES_CAL[mes.m].slice(1)} {mes.a}
            </b>
            <button type="button" onClick={() => cambiar(1)} aria-label="Mes siguiente">
              ›
            </button>
          </div>
          <div className="ce-mcal-g">
            {["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {celdas.map((d) => {
              const k = isoCal(d);
              const fuera = d.getMonth() !== mes.m;
              const lun = d.getDay() === 1 && (k >= hoy || k === valor);
              return (
                <button
                  type="button"
                  key={k}
                  disabled={!lun}
                  className={`${fuera ? "fuera " : ""}${lun ? "lun " : ""}${k === valor ? "sel " : ""}${marcados.includes(k) ? "ya" : ""}`}
                  title={marcados.includes(k) ? "Ya hay un curso igual ese lunes" : undefined}
                  onClick={() => (onChange(k), setAbierto(false))}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          {marcados.length > 0 && <div className="hint-text" style={{ margin: "6px 0 0" }}>En verde: ya hay un curso igual ese lunes.</div>}
        </div>
      )}
    </>
  );
}

// V57 -- Crear o editar un curso (una fecha de un curso de la Base de datos).
function FormCurso({ db, form, setForm, yo, ops, avisar, alCrear }) {
  const [infoDia, setInfoDia] = useState(false);
  const c = db.cursos.find((x) => x.id === form.cursoId);
  // V100 (maqueta V102, "56. me gusta la C pero agrégale la casilla
  // obligatoria que tiene la B"): después de crear el curso, el segundo paso
  // "Confirma el itinerario".
  const [paso2, setPaso2] = useState(null);
  const enEspera = c ? db.estudiantes.filter((e) => e.estado === "espera" && e.cursoId === c.id).length : 0;
  async function guardar() {
    if (!c) return avisar("Escoge el curso.");
    if (!form.inicio) return avisar("Escoge el lunes en que empieza.");
    if (form.cupo !== "" && !(Number(form.cupo) > 0)) return avisar("El cupo tiene que ser un número.");
    const nueva = !form.id;
    const linkGrupo = String(form.linkGrupo || "").trim();
    if (linkGrupo && !/^https?:\/\//i.test(linkGrupo)) return avisar("El link del grupo tiene que empezar con https://");
    const f = { id: form.id || nuevoId(), cursoId: c.id, inicio: form.inicio, cupo: form.cupo === "" ? null : Number(form.cupo), instructor: form.instructor, nota: (form.nota || "").trim(), activo: true, linkGrupo };
    const ok = await ops.guardarFecha(f, nueva, c);
    if (ok && nueva && db.conItinerario && Array.isArray(c.semana) && c.semana.some((x) => String(x || "").trim())) {
      setPaso2({ ...f, conItinerario: true });
      return;
    }
    if (ok) setForm(null);
    if (ok && nueva) alCrear?.(f, c);
  }
  const terminarPaso2 = () => {
    const f = paso2;
    setPaso2(null);
    setForm(null);
    alCrear?.(f, c);
  };
  if (paso2) {
    return (
      <div className="ce-form ce-form-curso" style={{ marginTop: 10 }}>
        <span className="ce-iti-paso">Curso creado · paso 2 de 2</span>
        {/* V111 ("177. sí"): sin "Lo confirmo después": el itinerario se confirma al crear el curso. */}
        <ConfirmarItinerario f={paso2} c={c} ops={ops} nitrox={llevaTeoriaNitrox(db, c)} alTerminar={terminarPaso2} />
      </div>
    );
  }
  return (
    <div className="ce-form ce-form-curso" style={{ marginTop: 10 }}>
      <b>{form.id ? "Editar este curso" : "Crear curso"}</b>
      {!form.id && enEspera > 0 && <div className="tec-recordatorio">Hay {enEspera} esperando un cupo de {c.nombre}. Cuando lo crees, pásalos desde su ficha.</div>}
      <div className="ce-form-fila">
        <label>
          Curso
          <select value={form.cursoId} disabled={!!form.id} onChange={(e) => setForm({ ...form, cursoId: e.target.value })}>
            <option value="">Escoge…</option>
            {/* V122 (maqueta V130, "6"): con el título de cada categoría. */}
            <OpcionesCursos cursos={db.cursos.filter((x) => x.activo || x.id === form.cursoId)} categorias={db.categorias} />
          </select>
        </label>
        {/* V80 (notas del 13-nov: 'Quita el "siempre lunes". y escribe el
            formato de la fecha completo "lunes"', y "Aquí para coger la
            fecha que me aparezca tipo calendario" → maqueta V81, "4. El
            calendario me gusta"): un calendario donde solo se tocan los
            lunes; en verde los que ya tienen ese mismo curso abierto. */}
        <div className="ce-campo-fecha">
          {/* V123 (nota 12-dic, "2. ok"): la "i" para cuando el curso empieza otro día. */}
          <span>
            Empieza el
            <button type="button" className="ce-info-i" aria-label="¿El curso empieza otro día?" aria-expanded={infoDia} onClick={() => setInfoDia(!infoDia)}>
              i
            </button>
          </span>
          {infoDia && (
            <div className="ce-info-pop">
              ¿El curso empieza otro día? Escoge el lunes de esa semana. Cuando el curso esté creado, cambias los días en &quot;Confirma el itinerario&quot; (o después, en la pestaña Itinerario).
            </div>
          )}
          <CalendarioLunes valor={form.inicio} onChange={(v) => setForm({ ...form, inicio: v })} marcados={c ? (db.fechas || []).filter((x) => x.activo && x.cursoId === c.id && x.id !== form.id).map((x) => x.inicio) : []} />
        </div>
      </div>
      <div className="ce-form-fila">
        <label>
          Cupo
          {/* V59 ("144"): un desplegable del 1 al 7. */}
          <select value={form.cupo} onChange={(e) => setForm({ ...form, cupo: e.target.value })}>
            <option value="">Sin límite</option>
            {[...new Set([1, 2, 3, 4, 5, 6, 7, ...(form.cupo && Number(form.cupo) > 7 ? [Number(form.cupo)] : [])])].map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Instructor
          <select value={form.instructor} onChange={(e) => setForm({ ...form, instructor: e.target.value })}>
            <option value="">Por definir</option>
            {db.instructores
              .filter((i) => i.activo || i.nombre === form.instructor)
              .map((i) => (
                <option key={i.id}>{i.nombre}</option>
              ))}
          </select>
        </label>
      </div>
      <label>
        Nota (opcional)
        <input value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} placeholder="Ej. en la tarde" />
      </label>
      {/* V119 (maqueta V123, "294. bien"): el grupo de WhatsApp de este curso. */}
      <label>
        Link del grupo de WhatsApp (opcional)
        <input value={form.linkGrupo || ""} onChange={(e) => setForm({ ...form, linkGrupo: e.target.value })} placeholder="https://chat.whatsapp.com/…" inputMode="url" />
        <span className="hint-text" style={{ margin: 0, fontWeight: 400 }}>
          Al registrarse, al estudiante le sale el botón para entrar al grupo. Vacío, no sale.
        </span>
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button className="btn btn-primary vj-btn" onClick={guardar}>
          {form.id ? "Guardar" : "Crear curso"}
        </button>
        <button className="btn secondary vj-btn" onClick={() => setForm(null)}>
          Cancelar
        </button>
        {form.id && yo.esTitular && (
          <button
            className="btn secondary vj-btn vj-rojo-txt"
            onClick={async () => {
              const k = ocupados(db, form.id);
              if (k > 0 && !window.confirm(`Este curso tiene ${k} estudiante${k === 1 ? "" : "s"}. Ya no van a salir en el curso (quedan cancelados, con su ficha en la base). ¿Borrarlo?`)) return;
              const ok = await ops.borrarFecha({ id: form.id, inicio: form.inicio }, c);
              if (ok) setForm(null);
            }}
          >
            Borrar este curso
          </button>
        )}
      </div>
    </div>
  );
}

// V55 -- Estudiantes: el listado de todos los que se han registrado, con
// buscador ("78": "la pestaña estudiantes debería de ser un listado de los
// estudiantes registrados, tipo historial con un search bar").
// V62 ("234. B"): cómo va cada curso, en palabras, con el color del puntito.
function lineaCurso(e) {
  if (e.estado === "espera") return { c: "amarillo", t: "esperando fecha" };
  if (e.estado === "curso") {
    if (!e.fechaInicio) return { c: "verde", t: "en curso" };
    return e.fechaInicio > hoyISO() ? { c: "verde", t: `empieza el ${fechaCursoCorta(e.fechaInicio)}` } : { c: "verde", t: `en curso (${fechaCursoCorta(e.fechaInicio)})` };
  }
  if (e.estado === "almacen") return { c: "naranja", t: "pendiente procesar" };
  if (e.estado === "certificacion") return { c: "rojo", t: "certificación lista" };
  if (e.estado === "entregada" || e.estado === "avisado") return { c: "gris", t: "terminado" };
  if (e.estado === "cancelado") return { c: "gris", t: "cancelado" };
  return { c: "gris", t: nombreEtapa(e.estado).toLowerCase() };
}

export function Directorio({ db, p, ir }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const td = soloDigitos(q);
  const porPersona = new Map();
  for (const e of db.estudiantes) {
    if (!porPersona.has(e.buzoId)) porPersona.set(e.buzoId, []);
    porPersona.get(e.buzoId).push(e);
  }
  const filas = [...porPersona.entries()]
    .map(([buzoId, ests]) => ({ b: db.buzos.find((x) => x.id === buzoId) || { nombre: "—" }, ests: ests.sort((a, b) => String(b.creadoEn || "").localeCompare(String(a.creadoEn || ""))) }))
    .filter(({ b }) => !t || (b.nombre || "").toLowerCase().includes(t) || (td.length >= 4 && (soloDigitos(b.doc).includes(td) || soloDigitos(b.cel).includes(td))) || (b.pasaporte || "").toLowerCase().includes(t))
    .sort((a, b) => (a.b.nombre || "").localeCompare(b.b.nombre || ""));
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Estudiantes
        </h1>
        {p.registrar && (
          <button className="btn btn-primary vj-btn" onClick={() => ir("nuevo")}>
            <IconPlus size={16} /> Nuevo estudiante
          </button>
        )}
      </div>
      <div style={{ marginTop: 12 }}>
        <Buscar value={q} onChange={setQ} placeholder="Buscar por nombre, cédula o celular…" />
      </div>
      <div className="hint-text" style={{ margin: "0 0 6px" }}>
        {filas.length} estudiante{filas.length === 1 ? "" : "s"} · de la A a la Z
      </div>
      <div className="card ce-dir">
        {filas.map(({ b, ests }) => (
          <div key={b.id || ests[0].id} className="ce-dir-fila">
            <button className="ce-dir-nombre" onClick={() => ir(`estudiante:${ests[0].id}`)}>
              {b.nombre}
            </button>
            <div className="ce-dir-cursos">
              {/* V62 ("234. B", maqueta de la 200): una línea por curso con un
                  puntito de color, en vez de dos etiquetas separadas. */}
              {ests.map((e) => {
                const l = lineaCurso(e);
                return (
                  <button key={e.id} className="ce-dir-curso" onClick={() => ir(`estudiante:${e.id}`)}>
                    <i className={`ce-punto ${l.c}`} />
                    <span>
                      {e.curso} — {l.t}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {!filas.length && <div className="hint-text" style={{ padding: "10px 0" }}>{t ? "No hay nadie con esa búsqueda." : "Todavía no hay estudiantes."}</div>}
      </div>
    </>
  );
}

export function Mas({ db, yo, p, ir }) {
  // V55: como el Más de los otros apps ("El menú de más se ve extraño,
  // corregir"), y con la Base de datos de los cursos ("ponme en 'más' un
  // botón de base de datos").
  const nProc = (db?.estudiantes || []).filter((e) => e.estado === "almacen").length;
  const opciones = [
    // V124 (maquetas V156–V158, "6. ok"): los "Listo para procesar", solo para procesarlos.
    ...(p.almacen ? [{ r: "procesar", t: `Procesar estudiantes${nProc ? ` (${nProc})` : ""}`, sub: "Su nombre, fecha de nacimiento y correo para SNSI; el No. y Procesado.", I: IconCheck }] : []),
    // V124 ("8. ok"): los cursos cerrados.
    // V124 (maqueta V156, "11. ok"): Historial, Correos y App Gus Dive con su permiso.
    ...(p.historial ? [{ r: "historial", t: "Historial de cursos", sub: "Los cursos cerrados.", I: IconHistory }] : []),
    // V76 (pedido explícito, con foto: "Cambiar base de datos por 'catalogo
    // de cursos'").
    { r: "basedatos", t: "Catálogo de cursos", sub: "Los cursos que damos y los instructores.", I: IconCatalog },
    // V67 ("4"): Estadísticas; y la Bitácora con su permiso ("3").
    ...(p.estadisticas ? [{ r: "estadisticas", t: "Estadísticas", sub: "Estudiantes, cursos, cobros, interesados y certificaciones.", I: IconChart }] : []),
    ...(p.bitacora ? [{ r: "bitacora", t: "Bitácora", sub: "Todo lo que se ha hecho, con quién y cuándo.", I: IconHistory }] : []),
    // V89 (maqueta V90, aprobada): Correos automáticos también aquí (presupuesto de cursos).
    // V110 (pedido explícito: "cada app debe tener su sección de correos
    // automáticos por separado"): ya no lleva a la de App Interno; es una
    // pantalla de este app, solo con sus correos.
    ...(p.correos ? [{ r: "correos", t: "Correos automáticos", sub: "Quién recibe la solicitud de presupuesto de cada curso.", I: IconMail }] : []),
    // V85 (maqueta V85, "1, a"): darle el app de los clientes a la gente.
    // V124 (nota 13-dic: "Pon 'quién usa el app gus dive' dentro de 'app gus
    // dive' y ponlo de último en el listado de 'más'"): de último, y "Quién usa"
    // (solo el Titular) pasa a estar dentro.
    ...(p.appgus ? [{ r: "appgus", t: "App Gus Dive (para los clientes)", sub: yo?.esTitular ? "El link, el código QR y quién lo usa." : "El link, el código QR y enviarlo por WhatsApp.", I: IconLink }] : []),
    // V76 (pedido explícito, con foto: "Quitame administracion de mas y
    // ponmelo en settings asi como lo tenemos en los otros apps") -- ya
    // estaba en Settings (el engranaje); aquí era un duplicado. Como en
    // App Interno y App Equipos de clientes, Administración vive solo ahí.
  ];
  return (
    <>
      <h1 className="page-title">Más</h1>
      {opciones.map((o) => (
        <button key={o.r} type="button" className="card hub-link-card vj-mas-card ce-mas-card" onClick={() => (o.href ? (window.location.href = o.href) : ir(o.r))}>
          <div className="hub-link-card-inner">
            <div className="hub-link-icon">
              <o.I size={20} />
            </div>
            <div>
              <div className="hub-link-title">{o.t}</div>
              <div className="hub-link-desc">{o.sub}</div>
            </div>
          </div>
        </button>
      ))}
    </>
  );
}

// V85 (maqueta V85, pregunta 1: "1, a") -- Más › App Gus Dive: el link del
// app de los clientes (/gus), su código QR para que lo escaneen en la tienda,
// "Copiar link", "Mandar por WhatsApp" (con el mensaje ya escrito) e
// "Imprimir el QR".
const MSG_APP_GUS = "Hola, descarga el app de Gus Dive para ver los próximos cursos y buceos, tus cursos y tus datos:";
// V116 (maqueta V118, "236. sí": "ponme un botón aquí para poder apagar y
// prender el acceso a poder descargar el app"): interruptor arriba (solo el
// Titular lo cambia; los demás ven si está prendida o apagada). Apagada: sin
// QR ni link, y la lista de lo que pasa mientras tanto.
export function AppGusDive({ ir, avisar, yo }) {
  const [imprimir, setImprimir] = useState(false);
  const [activa, setActiva] = useState(null); // null = cargando
  const [guardando, setGuardando] = useState(false);
  const url = urlCompleta("/gus");
  useEffect(() => {
    let vivo = true;
    fetch("/api/app-gus/activa", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => vivo && setActiva(j?.activa !== false))
      .catch(() => vivo && setActiva(true));
    return () => {
      vivo = false;
    };
  }, []);
  async function cambiar() {
    if (!yo?.esTitular || guardando || activa === null) return;
    const nueva = !activa;
    setGuardando(true);
    try {
      const r = await fetch("/api/app-gus/activa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activa: nueva }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.falta) avisar?.("Falta correr el SQL de la V116 (migration_105) para poder apagar el app.");
      else if (!r.ok || !j.ok) avisar?.(j.error || "No se pudo guardar. Intenta de nuevo.");
      else {
        setActiva(nueva);
        avisar?.(nueva ? "El app Gus Dive está prendida" : "El app Gus Dive está apagada");
      }
    } catch {
      avisar?.("No se pudo guardar. Intenta de nuevo.");
    }
    setGuardando(false);
  }
  function copiar() {
    try {
      navigator.clipboard
        .writeText(url)
        .then(() => avisar?.("Link copiado"))
        .catch(() => avisar?.(url));
    } catch {
      avisar?.(url);
    }
  }
  return (
    <>
      <a className="back-link" onClick={() => ir("mas")} style={{ cursor: "pointer" }}>
        ← Más
      </a>
      <h1 className="page-title">App Gus Dive</h1>
      <div className="hint-text" style={{ marginBottom: 12 }}>
        La app de los clientes: los próximos cursos y buceos, sus cursos, sus buceos y sus datos. Se instala desde el link, sin App Store.
      </div>
      <div className="card ce-appgus-sw">
        <div className="ce-appgus-sw-t">
          <b>App Gus Dive para los clientes</b>
          <span>
            {activa === null
              ? "Cargando…"
              : activa
                ? "Los clientes la pueden instalar y usar."
                : "Apagada: nadie la puede instalar ni usar. Los links de registro siguen funcionando."}
          </span>
          {activa !== null && <span className={`ce-appgus-est${activa ? " on" : ""}`}>{activa ? "Prendida" : "Apagada"}</span>}
        </div>
        {yo?.esTitular && (
          <button
            type="button"
            className={`ce-tog${activa ? " on" : ""}`}
            role="switch"
            aria-checked={!!activa}
            aria-label="App Gus Dive para los clientes"
            disabled={activa === null || guardando}
            onClick={cambiar}
          />
        )}
      </div>
      {activa === false && (
        <div className="card ce-appgus-off">
          <b>Mientras esté apagada:</b>
          <ul>
            <li>El link y el QR del app no se enseñan aquí.</li>
            <li>Quien abra el link del app (o el app que ya tenía instalada) va al link de interesados.</li>
            <li>En los links de registro no sale "Instala el app" ni "Volver al inicio".</li>
            <li>No se mandan avisos al celular de cursos o buceos nuevos.</li>
          </ul>
          Siguen funcionando: el registro de cursos (con los documentos y la foto), el de interesados y la inscripción a los buceos.
        </div>
      )}
      {activa === true && (
      <div className="card ce-appgus">
        <div className="ce-appgus-qr" dangerouslySetInnerHTML={{ __html: svgQr(url, 5) }} />
        <div className="hint-text">Que lo escaneen con la cámara del celular</div>
        <div className="ce-appgus-url">{url}</div>
        <div className="ce-appgus-bot">
          <button className="btn secondary vj-btn" onClick={copiar}>
            Copiar link
          </button>
          <a className="btn vj-btn ce-wa" href={`https://wa.me/?text=${encodeURIComponent(`${MSG_APP_GUS} ${url}`)}`} target="_blank" rel="noopener noreferrer">
            <IconoWA on /> Enviar por WhatsApp
          </a>
          <button className="btn secondary vj-btn" onClick={() => setImprimir(true)}>
            Imprimir el QR
          </button>
        </div>
      </div>
      )}
      {imprimir && activa && <VentanaQr url={url} titulo="Descarga el app de Gus Dive" onCerrar={() => setImprimir(false)} />}
      {/* V124 (nota 13-dic): "Quién usa el app Gus Dive" ahora está aquí (solo el Titular). */}
      {yo?.esTitular && (
        <button type="button" className="card hub-link-card vj-mas-card ce-mas-card" style={{ marginTop: 14 }} onClick={() => ir("usoapp")}>
          <div className="hub-link-card-inner">
            <div className="hub-link-icon">
              <IconUsers size={20} />
            </div>
            <div>
              <div className="hub-link-title">Quién usa el app Gus Dive</div>
              <div className="hub-link-desc">Los buzos que han entrado al app, y cuándo fue la última vez.</div>
            </div>
          </div>
        </button>
      )}
    </>
  );
}

// V85 (nota del 15-nov, con foto de Más: "necesito que aquí me pongas algo
// para yo poder ver todos los buzos que interactúan con el app Gus Dive.
// Solo yo tendré acceso a esto") -- Más › "Quién usa el app Gus Dive", solo
// el Titular: quién entró al app con su cédula, cuándo fue la última vez,
// cuántas visitas lleva, si la tiene instalada y si activó los avisos.
// (Quien solo mira el app sin entrar con su cédula no se puede saber quién es.)
const cuandoUso = (iso) => {
  const d = new Date(iso);
  const hoy = hoyISO();
  const dia = new Date(d.getTime() - 4 * 3600000).toISOString().slice(0, 10);
  const hora = d.toLocaleTimeString("es-DO", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santo_Domingo" });
  return dia === hoy ? `hoy ${hora}` : `${fechaCursoCorta(dia)} ${hora}`;
};
// V110: Más › Correos automáticos de Control Estudiantes (solo el Titular).
// V124: con el permiso "Correos automáticos" (el Titular y los administradores siempre).
// Hoy el único correo de este app con destinatarios es el del presupuesto
// (app_config.presupuesto_correos, el mismo que antes estaba en App Interno).
export function CorreosEstudiantes({ ir }) {
  const [correos, setCorreos] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    createClient()
      .from("app_config")
      .select("presupuesto_correos")
      .maybeSingle()
      .then(({ data, error: e }) => {
        if (e) setError("No se pudieron cargar los correos. Revisa que ya se haya corrido migration_100.sql.");
        else setCorreos(data?.presupuesto_correos || []);
      });
  }, []);
  return (
    <>
      <a className="back-link" onClick={() => ir("mas")} style={{ cursor: "pointer" }}>
        ← Más
      </a>
      <h1 className="page-title">Correos automáticos</h1>
      {error && <div className="card hint-text" style={{ color: "var(--rojo)" }}>{error}</div>}
      {!error && correos === null && <LoadingLogo dentro src="/logo-gus-estudiantes-transparente.png" />}
      {correos !== null && (
        <SeccionColapsable titulo="Presupuesto de cursos" abiertoInicial>
          <CorreosAlmacen
            correosIniciales={correos}
            campo="presupuesto_correos"
            rpc="est_guardar_correos_presupuesto"
            nota="Cada vez que se manda la solicitud de presupuesto de un curso, a estos correos les llega (con el total, el detalle, los inscritos y las gorras de OWD). Se pueden poner varios."
          />
        </SeccionColapsable>
      )}
    </>
  );
}

export function UsoAppGus({ ir }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch("/api/app-gus/uso")
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "No se pudo cargar.");
        setDatos(j);
      })
      .catch((e) => setError(e.message));
  }, []);
  const t = q.trim().toLowerCase();
  const lista = (datos?.personas || []).filter((x) => !t || `${x.nombre} ${x.cel}`.toLowerCase().includes(t));
  return (
    <>
      <a className="back-link" onClick={() => ir("appgus")} style={{ cursor: "pointer" }}>
        ← App Gus Dive
      </a>
      <h1 className="page-title">Quién usa el app Gus Dive</h1>
      <div className="hint-text" style={{ marginBottom: 12 }}>
        Los buzos que han entrado al app con su cédula. Quien solo la mira sin entrar no sale aquí. Solo tú ves esta pantalla.
      </div>
      {error && <div className="card aviso-box">{error}</div>}
      {datos?.falta && <div className="card aviso-box">Falta correr en Supabase el SQL de la V85 (migration_99.sql).</div>}
      {!datos && !error && <LoadingLogo dentro src="/logo-gus-estudiantes-transparente.png" />}
      {datos && !datos.falta && (
        <>
          <div className="ce-cuadros">
            <div className="ce-cuadro">
              <b>{datos.personas.length}</b>
              <span>Personas que han entrado</span>
            </div>
            <div className="ce-cuadro">
              <b>{datos.personas.filter((x) => x.instalada).length}</b>
              <span>Con el app instalada</span>
            </div>
            <div className="ce-cuadro">
              <b>{datos.celularesConAvisos}</b>
              <span>Celulares con avisos activados</span>
            </div>
          </div>
          <Buscar value={q} onChange={setQ} placeholder="Buscar por nombre o celular…" />
          <div className="card vj-lista">
            {lista.map((x) => (
              <div key={x.id} className="ce-uso-fila">
                <div className="ce-uso-main">
                  <b>{x.nombre}</b>
                  <small>
                    {[formatoCel(x.cel), `Última vez: ${cuandoUso(x.ultima)}`, `${x.veces} ${x.veces === 1 ? "visita" : "visitas"}`, `desde el ${fechaCursoCorta(new Date(new Date(x.primera).getTime() - 4 * 3600000).toISOString().slice(0, 10))}`].filter(Boolean).join(" · ")}
                  </small>
                </div>
                <div className="ce-uso-chips">
                  {x.instalada && <span className="ce-chip azul">Instalada</span>}
                  {x.avisos && <span className="ce-chip curso">Avisos</span>}
                </div>
              </div>
            ))}
            {!lista.length && <div className="hint-text" style={{ padding: 14 }}>{t ? "No hay nadie con esa búsqueda." : "Todavía nadie ha entrado al app con su cédula."}</div>}
          </div>
        </>
      )}
    </>
  );
}

export function Bitacora({ db, ir }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const filas = db.bitacora.filter((x) => !t || `${x.texto} ${x.quien} ${x.antes || ""} ${x.despues || ""}`.toLowerCase().includes(t));
  return (
    <>
      <a className="back-link" onClick={() => ir("mas")} style={{ cursor: "pointer" }}>
        ← Más
      </a>
      <h1 className="page-title">Bitácora</h1>
      <Buscar value={q} onChange={setQ} placeholder="Buscar en la bitácora…" />
      <div className="card" style={{ padding: "4px 14px" }}>
        {filas.map((x) => (
          <div key={x.id} className="ce-nota">
            {x.estudianteId && db.estudiantes.some((e) => e.id === x.estudianteId) ? (
              <a className="vj-link" onClick={() => ir(`estudiante:${x.estudianteId}`)}>
                {x.texto}
              </a>
            ) : (
              x.texto
            )}
            {(x.antes || x.despues) && (
              <div className="hint-text" style={{ margin: 0 }}>
                {x.antes || "—"} → {x.despues || "—"}
              </div>
            )}
            <small>
              {x.quien} · {new Date(x.cuando).toLocaleString("es-DO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
            </small>
          </div>
        ))}
        {!filas.length && <div className="hint-text" style={{ padding: "10px 0" }}>Nada todavía.</div>}
      </div>
    </>
  );
}

// V124 (maquetas V157/V158, "8. ok": "esos cursos cerrados que figuren en un
// 'historial de cursos' en más"): los cursos cerrados, del más nuevo al más
// viejo, por año, con buscador. Al tocar uno se abre su página (ahí se reabre).
export function HistorialCursos({ db, ir }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const sinSql = (db.fechas || []).length > 0 && !(db.fechas || []).some((f) => f.conCierre);
  const lista = (db.fechas || [])
    .filter((f) => f.cerradoEn)
    .map((f) => ({ f, c: db.cursos.find((x) => x.id === f.cursoId) }))
    .filter(({ f, c }) => !t || `${c?.nombre || ""} ${f.instructor || ""} ${f.inicio}`.toLowerCase().includes(t))
    .sort((a, b) => b.f.inicio.localeCompare(a.f.inicio));
  const anos = [...new Set(lista.map(({ f }) => f.inicio.slice(0, 4)))];
  return (
    <>
      <a className="back-link" onClick={() => ir("mas")} style={{ cursor: "pointer" }}>
        ← Más
      </a>
      <h1 className="page-title">Historial de cursos</h1>
      {sinSql && <div className="card aviso-box">Falta correr en Supabase el SQL de la V124 (todo_v124_una_sola_vez.sql).</div>}
      <input className="ce-input" placeholder="Buscar por curso o instructor…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      {!lista.length && <div className="card hint-text">{t ? "No hay cursos cerrados con eso." : "Todavía no hay cursos cerrados. Se cierran desde la página de cada curso cuando ya está todo listo."}</div>}
      {anos.map((a) => (
        <div key={a}>
          <h3 className="ce-hist-ano">{a}</h3>
          {lista
            .filter(({ f }) => f.inicio.startsWith(a))
            .map(({ f }) => (
              <div key={f.id} className="ce-abierto">
                <TarjetaCurso db={db} f={f} onClick={() => ir(`curso:${f.id}`)} />
              </div>
            ))}
        </div>
      ))}
    </>
  );
}
