"use client";

import { Fragment, useState, useEffect } from "react";
import { Atras } from "@/components/viajes/Piezas";
import { IconoWA, CampoCel } from "@/components/viajes/Piezas";
import { IconCheck, IconEdit, IconCamera, IconEye } from "@/components/icons";
import {
  PASOS,
  ESTADOS_PASO,
  EXAMEN,
  ESCUELAS,
  FORMAS_PAGO,
  ETAPAS,
  NOTAS_RAPIDAS,
  pasosDe,
  pasosIniciales,
  pagado,
  debe,
  leTocaPaso,
  hechoPaso,
  pagoListo,
  faltaDe,
  faltaClases,
  listoParaAlmacen,
  nombreExamen,
  nombreEtapa,
  mensajeCertificacion,
  linkWhatsApp,
  rd,
  hoyISO,
  fechaCorta,
  fechaDeIso,
  edad,
  soloDigitos,
  fechasDe,
  textoCupo,
  fechaCursoCorta,
  quedan,
} from "@/lib/estudiantes/modelo";
import { formatoCel, formatoCedula } from "@/lib/viajes/modelo";
import { cursoDe, buzoDe, nitroxJuntoDe, owdJuntoDe } from "./Inicio";
import { nuevoId } from "@/lib/estudiantes/datos";
import { TambienParaOtros, otrosParaPaso } from "./PasosGrupo";
import FechaNacimiento from "@/components/FechaNacimiento";
import { pideCertificado, pideDentista, SALUD_OTRO } from "@/lib/estudiantes/declaracion";
import { esOwd } from "@/lib/estudiantes/junto";
import { createClient } from "@/lib/supabase/client";

// V60 ("164"): los intereses abiertos de esta persona (por su ficha de buzo o
// por el mismo documento).
const interesesDe = (db, b) => {
  const doc = soloDigitos(b.doc);
  const pas = String(b.pasaporte || "").replace(/\s/g, "").toUpperCase();
  return (db.interesados || []).filter(
    (i) =>
      ["nuevo", "escribimos", "va"].includes(i.estado) &&
      ((i.buzoId && i.buzoId === b.id) || (i.documento && ((doc.length === 11 && soloDigitos(i.documento) === doc) || (pas && i.documento.toUpperCase() === pas))))
  );
};

// La ficha del estudiante: el mismo camino del sheet, de izquierda a
// derecha. Cada paso guarda solo quién lo hizo y cuándo ("ya no hay que
// escribir fechas a mano").

const NIVELES = ["Open Water Diver", "OWD + Nitrox", "Advanced OWD", "Rescue Diver", "Divemaster", "Instructor Course", "Freediving"];
const cuando = (s) => (s?.en ? `${fechaDeIso(s.en)}${s.por ? ` · ${s.por}` : ""}` : "");

// V57 -- "dame ese poder absoluto": el Titular puede quitar un pago o una
// nota de seguimiento puesta por error. Pide confirmar en el mismo lugar.
function QuitarMini({ que, alQuitar }) {
  const [seguro, setSeguro] = useState(false);
  if (!seguro)
    return (
      <button type="button" className="ce-quitar" title={`Quitar ${que}`} onClick={() => setSeguro(true)}>
        Quitar
      </button>
    );
  return (
    <span className="ce-quitar-conf">
      ¿Quitar {que}?
      <button type="button" className="ce-quitar si" onClick={() => (setSeguro(false), alQuitar())}>
        Sí
      </button>
      <button type="button" className="ce-quitar" onClick={() => setSeguro(false)}>
        No
      </button>
    </span>
  );
}

// V57 -- La foto de perfil (la que subió en el link) en la ficha.
function Avatar({ ruta, nombre, ops }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let vivo = true;
    if (ruta && ops.urlArchivo) ops.urlArchivo(ruta).then((u) => vivo && setUrl(u || ""));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruta]);
  const iniciales = String(nombre || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0].toUpperCase())
    .join("");
  return url ? (
    <img className="ce-avatar" src={url} alt={nombre} onClick={() => ops.verArchivo(ruta)} />
  ) : (
    <div className="ce-avatar">{iniciales || "?"}</div>
  );
}

// V95 (maqueta v95, aprobada): "Deshacer" en letra chica, con confirmación.
function Hecho({ titulo, sello, extra, deshacer, pregunta, aviso }) {
  const [conf, setConf] = useState(false);
  return (
    <>
      <div className="ce-dato">
        <span>{titulo}</span>
        <span>
          {cuando(sello)}
          {extra ? ` · ${extra}` : ""}
          {deshacer && !conf && (
            <button type="button" className="ce-deshacer" onClick={() => setConf(true)}>
              Deshacer
            </button>
          )}
        </span>
      </div>
      {deshacer && conf && (
        <div className="ce-gp-panel ce-deshacer-conf">
          <h3>{pregunta || `¿Deshacer "${titulo}"?`}</h3>
          <div className="hint-text" style={{ marginTop: 2 }}>
            {aviso || "Vuelve a quedar pendiente."} Queda anotado en la bitácora.
          </div>
          <div className="ce-gp-pie">
            <button
              type="button"
              className="btn ce-gp-boton"
              onClick={async () => {
                setConf(false);
                await deshacer();
              }}
            >
              Sí, deshacer
            </button>
            <button type="button" className="btn secondary" onClick={() => setConf(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// V122 (maqueta V135/V138): el récord de entrenamiento del estudiante: lo que
// ya tiene y lo que falta; "Ver récord" abre el PDF (lib/estudiantes/record-pdf.js).
const CLASES_RECORD = ["teoria1", "teoria2", "teoria3", "examen", "piscina", "caleta1", "caleta2", "caletaNocturna"];
function RecordEntrenamiento({ db, est, b, c, fecha }) {
  const dc = est.etapas?.declaracion;
  const fechas = est.etapas?.pasosEn || {};
  const clases = CLASES_RECORD.filter((k) => (k === "examen" ? c?.llevaExamen !== false : (c?.pasos || []).includes(k)));
  const hechas = clases.filter((k) => fechas[k]).length;
  const nombreInstr = est.instructor || fecha?.instructor || "";
  const ins = (db.instructores || []).find((i) => i.nombre === nombreInstr);
  const faltaDatos = [!b.nac && "nacimiento", !(b.doc || b.pasaporte) && "cédula", !b.emergencia && "contacto de emergencia"].filter(Boolean);
  const filas = [
    { t: "Sus datos", d: "Nombre, nacimiento, cédula y contacto de emergencia", ok: !faltaDatos.length, falta: `Falta: ${faltaDatos.join(", ")}` },
    { t: "Declaración y salud", d: dc ? `Aceptada el ${fechaCorta(String(dc.en).slice(0, 10))}` : "La llena en el link de registro", ok: !!dc, falta: "Falta" },
    { t: "Su firma", d: "La del link de registro", ok: !!est.firma, falta: "Falta" },
    { t: "Clases y buceos", d: "Cada una con su fecha y las dos firmas", ok: clases.length > 0 && hechas === clases.length, falta: `${hechas} de ${clases.length}` },
    { t: "Firma del instructor", d: nombreInstr ? `${nombreInstr}${ins?.snsi ? ` · Miembro SNSI No. ${ins.snsi}` : ""}` : "Sin instructor", ok: !!ins?.firma && !!ins?.snsi, falta: nombreInstr ? "Falta en Catálogo › Instructores" : "Falta" },
  ];
  const listos = filas.filter((x) => x.ok).length;
  return (
    <div className="ce-etapa">
      <h4>
        Récord de entrenamiento
        <span className={`ce-chip ${listos === filas.length ? "ok" : "curso"}`}>{listos === filas.length ? "Completo" : "Pendiente"}</span>
      </h4>
      {filas.map((x) => (
        <div key={x.t} className="ce-dato">
          <span>
            {x.t}
            <small style={{ display: "block", color: "#6b7a87" }}>{x.d}</small>
          </span>
          <span className={x.ok ? "ce-rec-ok" : "ce-rec-falta"}>{x.ok ? "Listo" : x.falta}</span>
        </div>
      ))}
      {/* V123 (maqueta V148, "13. ok"): las 2 versiones: la de Gus y la de SNSI (por ahora solo Open Water). */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button type="button" className="btn secondary vj-mini" onClick={() => window.open(`/api/estudiantes/record?id=${encodeURIComponent(est.id)}`, "_blank", "noopener")}>
          Récord Gus (PDF)
        </button>
        {esOwd(c?.nombre || est.curso) && (
          <button type="button" className="btn secondary vj-mini" onClick={() => window.open(`/api/estudiantes/record?id=${encodeURIComponent(est.id)}&v=snsi`, "_blank", "noopener")}>
            Récord SNSI (PDF)
          </button>
        )}
      </div>
    </div>
  );
}

// V121 (maqueta V126, "4"): "Copia en el Drive: al día · Abrir carpeta". La
// copia la hace el app sola (lib/estudiantes/drive.js); aquí solo se ve.
function CopiaDrive({ buzoId, est, ops, ver }) {
  const [r, setR] = useState(undefined);
  const [otra, setOtra] = useState(false);
  useEffect(() => {
    let vivo = true;
    createClient()
      .from("est_drive")
      .select("url, en, error")
      .eq("buzo_id", buzoId)
      .maybeSingle()
      .then(({ data, error }) => vivo && setR(error ? null : data || false));
    return () => {
      vivo = false;
    };
  }, [buzoId, ver]);
  if (r === undefined || r === null) return null; // cargando, o falta el SQL
  const reintentar = async () => {
    setOtra(true);
    const x = await ops.copiaDrive(est);
    setOtra(false);
    if (x?.apagado) return setR({ ...r, error: "El Drive no está conectado todavía." });
    const { data } = await createClient().from("est_drive").select("url, en, error").eq("buzo_id", buzoId).maybeSingle();
    setR(data || false);
  };
  return (
    <div className="ce-dato ce-drive">
      <span>Copia en el Drive</span>
      <span>
        {!r ? (
          "Todavía no"
        ) : r.error ? (
          <span className="ce-drive-mal">No se pudo copiar</span>
        ) : (
          <>Al día · {fechaCorta(String(r.en).slice(0, 10))}</>
        )}
        {r?.url && !r.error && (
          <>
            {" · "}
            <a href={r.url} target="_blank" rel="noreferrer">
              Abrir carpeta
            </a>
          </>
        )}
        {(!r || r.error) && (
          <button type="button" className="ce-deshacer" disabled={otra} onClick={reintentar}>
            {otra ? "Copiando…" : r ? "Reintentar" : "Copiar ahora"}
          </button>
        )}
      </span>
    </div>
  );
}

// V121 (maqueta V126, "3"): la declaración y el cuestionario de salud del link.
function DeclaracionSalud({ est, etapas, puede, marcar }) {
  const dc = etapas.declaracion;
  if (!dc) {
    // Los que se registraron antes (o los que se anotaron desde la tienda).
    return (
      <div className="ce-etapa">
        <h4>Declaración y salud</h4>
        <div className="hint-text" style={{ margin: 0 }}>
          {est.via === "link" ? "Se registró antes de la declaración." : "No la ha llenado: se anotó desde la tienda."}
        </div>
      </div>
    );
  }
  const marco = dc.salud.map((s) => (s === SALUD_OTRO && dc.otro ? `Otro: ${dc.otro}` : s));
  const pide = pideCertificado(dc);
  return (
    <div className="ce-etapa">
      <h4>Declaración y salud</h4>
      <div className="ce-dato">
        <span>Declaración</span>
        <span>
          Aceptada · {fechaCorta(String(dc.en).slice(0, 10))}
          {dc.porTutor ? " · por su tutor" : ""}
        </span>
      </div>
      <div className="ce-dato">
        <span>Cuestionario de salud</span>
        <span>{marco.length ? `Marcó: ${marco.join(", ")}` : "No marcó nada"}</span>
      </div>
      <div className="ce-dato">
        <span>En buena forma física</span>
        <span>{dc.forma ? "Sí" : "No lo marcó"}</span>
      </div>
      {/* V123 (maqueta V148, "12"): lo dental pide que consulte con su dentista. */}
      {pideDentista(dc) && <div className="ce-salud-aviso">Que consulte con su dentista antes de entrar al agua.</div>}
      {pide &&
        (etapas.certMedico ? (
          <Hecho titulo="Certificado médico recibido" sello={etapas.certMedico} />
        ) : (
          <>
            <div className="ce-salud-aviso">Pedir certificado médico antes de entrar al agua.</div>
            {puede && (
              <button type="button" className="btn secondary vj-mini" style={{ marginTop: 8 }} onClick={marcar}>
                Certificado recibido
              </button>
            )}
          </>
        ))}
      {!pide && <div className="hint-text" style={{ margin: "6px 0 0" }}>Todo en orden.</div>}
    </div>
  );
}

// V123 (maqueta V150, "15. 3": "si y pon un fácil acceso a ver la cédula que
// subió el cliente"): el lugar de nacimiento para el récord de SNSI. El app lo
// lee de la cédula (sola en los Open Water, la primera vez que se abre la ficha
// con esa cédula; en los demás, con "Leer de la cédula") y la tienda lo
// confirma o lo corrige. Solo lo confirmado sale en el récord de SNSI.
// Sin el SQL (migration_114) no sale.
const MOTIVO_LUGAR = {
  sin_llave: "Para leerlo de la cédula falta la llave de la IA en Vercel.",
  formato: "La cédula está en un formato que no se puede leer (HEIC). Escríbelo.",
  grande: "La foto de la cédula pesa mucho para leerla. Escríbelo.",
  no_se_lee: "No se pudo leer de la cédula. Escríbelo.",
  sin_cedula: "Todavía no tiene la cédula subida.",
};
let iaSinLlave = false; // para no volver a preguntar en cada ficha
function LugarNacimiento({ b, p, ops, yo, auto }) {
  const lec = b.lugarLectura || null;
  const deEsta = lec && lec.de === b.docFoto ? lec : null;
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState(null); // escribiéndolo / corrigiéndolo
  async function leer() {
    setLeyendo(true);
    setError("");
    try {
      const r = await fetch("/api/estudiantes/lugar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ buzoId: b.id }) }).then((x) => x.json());
      if (r?.ok && r.lectura) await ops.cambiarBuzo(b, { lugarLectura: r.lectura });
      else {
        if (r?.motivo === "sin_llave") iaSinLlave = true;
        setError(MOTIVO_LUGAR[r?.motivo] || "No se pudo leer ahora. Prueba otra vez más tarde.");
      }
    } catch {
      setError("No se pudo leer ahora. Prueba otra vez más tarde.");
    }
    setLeyendo(false);
  }
  useEffect(() => {
    if (auto && p.estudiantes && b.docFoto && !b.lugar && !deEsta && !iaSinLlave) leer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, b.docFoto]);
  function confirmar(valor) {
    const v = String(valor || "").trim().slice(0, 80);
    if (!v) return;
    const corrigio = !deEsta?.texto || v !== deEsta.texto;
    ops.cambiarBuzo(b, { lugar: v, lugarLectura: { ...(lec || {}), confirmadoPor: yo.corto, confirmadoEn: new Date().toISOString(), corregido: corrigio } }, `${corrigio ? "Escribió" : "Confirmó"} el lugar de nacimiento de ${b.nombre}: ${v}`);
    setTexto(null);
  }
  const verCedula = b.docFoto && p.documentos && (
    <button type="button" className="ce-lugar-ver" onClick={() => ops.verArchivo(b.docFoto)}>
      <IconEye size={14} /> Ver la cédula
    </button>
  );
  let cuerpo;
  if (texto !== null)
    cuerpo = (
      <div className="ce-lugar-caja">
        <input className="ce-input" autoFocus maxLength={80} placeholder="Ej.: Santo Domingo, D.N." value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && confirmar(texto)} />
        <div className="ce-lugar-bts">
          <button type="button" className="btn vj-mini ce-lugar-ok" disabled={!texto.trim()} onClick={() => confirmar(texto)}>
            Guardar
          </button>
          <button type="button" className="btn secondary vj-mini" onClick={() => setTexto(null)}>
            Cancelar
          </button>
          {verCedula}
        </div>
      </div>
    );
  else if (b.lugar)
    cuerpo = (
      <span className="ce-lugar-val">
        {b.lugar}
        <span className="ce-lugar-nota">
          {lec?.confirmadoPor ? `${lec.corregido ? "Escrito" : "Confirmado"} por ${lec.confirmadoPor}` : "Confirmado"}
          {p.estudiantes && (
            <>
              {" · "}
              <a className="vj-link" onClick={() => setTexto(b.lugar)}>
                Cambiar
              </a>
            </>
          )}
        </span>
        {verCedula}
      </span>
    );
  else if (leyendo) cuerpo = <span className="ce-lugar-nota">Leyendo la cédula…</span>;
  else if (deEsta?.texto)
    cuerpo = (
      <div className="ce-lugar-caja leido">
        <b>Leído de la cédula: {deEsta.texto}</b>
        <div className="ce-lugar-bts">
          {p.estudiantes && (
            <>
              <button type="button" className="btn vj-mini ce-lugar-ok" onClick={() => confirmar(deEsta.texto)}>
                Confirmar
              </button>
              <button type="button" className="btn secondary vj-mini" onClick={() => setTexto(deEsta.texto)}>
                Corregir
              </button>
            </>
          )}
          {verCedula}
        </div>
      </div>
    );
  else
    cuerpo = (
      <div className="ce-lugar-caja">
        <span className="ce-lugar-nota">{error || (deEsta?.motivo ? MOTIVO_LUGAR[deEsta.motivo] || MOTIVO_LUGAR.no_se_lee : b.docFoto ? "Sin confirmar." : "Sin cédula subida.")}</span>
        {(p.estudiantes || verCedula) && (
          <div className="ce-lugar-bts">
            {p.estudiantes && (
              <button type="button" className="btn secondary vj-mini" onClick={() => setTexto("")}>
                Escribirlo
              </button>
            )}
            {p.estudiantes && b.docFoto && !deEsta && !iaSinLlave && (
              <button type="button" className="btn secondary vj-mini" onClick={leer}>
                Leer de la cédula
              </button>
            )}
            {verCedula}
          </div>
        )}
      </div>
    );
  return (
    <div className={`ce-dato ce-lugar${texto !== null || (!b.lugar && !leyendo) ? " abierto" : ""}`}>
      <span>Lugar de nacimiento</span>
      {cuerpo}
    </div>
  );
}

export function Ficha({ db, p, yo, ops, ir, avisar, id }) {
  const est = db.estudiantes.find((x) => x.id === id);
  const b = buzoDe(db, est);
  const c = cursoDe(db, est);
  const [editDatos, setEditDatos] = useState(false);
  const [editCurso, setEditCurso] = useState(false);
  const [pago, setPago] = useState(null);
  const [precio, setPrecio] = useState(est.precio == null ? "" : String(est.precio));
  const [nota, setNota] = useState("");
  const [cert, setCert] = useState(est.numeroCert || "");
  const [borrar, setBorrar] = useState(null);
  const [subiendo, setSubiendo] = useState("");
  const [verBitacora, setVerBitacora] = useState(false);
  // V95 (maqueta v95, aprobada): "¿también para los demás?" y "Dar de baja" con confirmación.
  const [tambien, setTambien] = useState(null);
  const [baja, setBaja] = useState(false);
  // V119 (maqueta V123, "295. ok"): mandar el manual del curso (con el botón;
  // nunca sale solo). `ofrecerManual`: el aviso al guardar el pago que completa.
  const [ofrecerManual, setOfrecerManual] = useState(false);
  const [confManual, setConfManual] = useState(false);
  const [mandandoManual, setMandandoManual] = useState(false);
  const [driveVer, setDriveVer] = useState(0); // V121: para volver a leer la copia del Drive

  const cambiar = (cambios, texto, antes, despues) => ops.cambiarEst(est, cambios, `${texto}: ${b.nombre}`, antes, despues);
  const etapas = est.etapas || {};
  const sello = ops.sello();
  const falta = faltaDe(est, c);
  // V55: la lista de espera cuenta como el paso 1 (todavía no empieza).
  const idx = est.estado === "cancelado" ? -1 : ETAPAS.findIndex((e) => e.k === (est.estado === "avisado" ? "entregada" : est.estado === "espera" ? "curso" : est.estado));
  const fecha = est.fechaId ? (db.fechas || []).find((f) => f.id === est.fechaId) : null;
  // V101 (maqueta V105, "75. sí", "76. B"): el Nitrox que va con el Open Water
  // (misma semana; la teoría la cuadra con el instructor), y al revés.
  const owdJunto = owdJuntoDe(db, est);
  const nitroxJunto = owdJunto ? null : nitroxJuntoDe(db, est);
  const inicioOwd = owdJunto ? owdJunto.fechaInicio || (db.fechas || []).find((f) => f.id === owdJunto.fechaId)?.inicio || "" : "";
  const fechasLibres = c ? fechasDe(db, c.id, { soloFuturas: true }).filter((f) => quedan(db, f) !== 0) : [];
  const puedeAlgo = p.estudiantes || p.almacen || p.entregar;
  const enEspera = est.estado === "espera";
  // V122 (maqueta V135): la misma línea de avisos de la página del curso, de este estudiante.
  const avisosFicha = [
    p.montos && debe(est) > 0 && [`Debe ${rd(debe(est))}`, "r"],
    !b.foto && ["Falta foto", "a"],
    !b.docFoto && ["Falta cédula", "a"],
    pideCertificado(etapas.declaracion) && !etapas.certMedico && ["Necesita certificado médico", "a"],
    pideDentista(etapas.declaracion) && ["Que consulte con su dentista", "a"],
    est.estado === "curso" && leTocaPaso(est, c, "record") && !hechoPaso(est, "record") && ["Récord de entrenamiento pendiente", "a"],
    nitroxJunto && ["Con Nitrox", ""],
  ].filter(Boolean);

  function marcarPaso(k, v) {
    const antes = (est.pasos || {})[k] || "pendiente";
    if (antes === v) return;
    // V122 (maqueta V138): la fecha del paso, para el récord de entrenamiento.
    const pasosEn = { ...(etapas.pasosEn || {}) };
    if (v === "listo") pasosEn[k] = hoyISO();
    else delete pasosEn[k];
    cambiar({ pasos: { ...est.pasos, [k]: v }, etapas: { ...etapas, pasosEn } }, PASOS.find((x) => x.k === k)?.t || k, ESTADOS_PASO.find((x) => x.v === antes)?.t, ESTADOS_PASO.find((x) => x.v === v)?.t);
    setTambien(v === "listo" && otrosParaPaso(db, est, k).length ? k : null);
  }
  // V95: "Deshacer" sale solo en la última marca del camino, para no dañar el orden.
  const CADENA = ["mandado", "recibido", "drive", "procesado", "cert", "avisado", "entregada"];
  const ultimaMarca = [...CADENA].reverse().find((k) => etapas[k]);
  const sinEtapa = (k) => {
    const o = { ...etapas };
    delete o[k];
    return o;
  };
  const DESHACER = {
    mandado: p.estudiantes && est.estado === "almacen" && (() => cambiar({ estado: "curso", etapas: sinEtapa("mandado") }, 'Deshizo "Mandado a procesar"', "Pendiente procesar", "En curso")),
    recibido: p.almacen && est.estado === "almacen" && (() => cambiar({ etapas: sinEtapa("recibido") }, 'Deshizo "Recibido para procesar"', cuando(etapas.recibido), "Pendiente")),
    drive: p.almacen && est.estado === "almacen" && (() => cambiar({ etapas: sinEtapa("drive") }, 'Deshizo "Subido al Drive"', cuando(etapas.drive), "Pendiente")),
    procesado:
      p.almacen &&
      est.estado === "almacen" &&
      (() => {
        // El No. de certificación se queda escrito para volver a marcarlo.
        setCert(est.numeroCert || "");
        return cambiar({ etapas: sinEtapa("procesado") }, 'Deshizo "Procesado"', est.numeroCert ? `No. ${est.numeroCert}` : cuando(etapas.procesado), "Pendiente");
      }),
    cert: p.almacen && est.estado === "certificacion" && (() => cambiar({ estado: "almacen", etapas: sinEtapa("cert") }, 'Deshizo "Llegó la certificación"', "Certificación", "Pendiente procesar")),
    avisado: p.entregar && ["entregada", "avisado"].includes(est.estado) && (() => cambiar({ estado: "certificacion", etapas: sinEtapa("avisado") }, 'Deshizo "Le avisaron"', "Avisado", "Certificación")),
  };
  const deshacerDe = (k) => (k === ultimaMarca && DESHACER[k]) || null;
  const faltaCl = faltaClases(est, c);
  function agregarNota(t) {
    const texto = String(t || "").trim();
    if (!texto) return;
    cambiar({ seguimiento: [{ texto, por: yo.corto, en: new Date().toISOString() }, ...(est.seguimiento || [])] }, "Nota de seguimiento", null, texto);
    setNota("");
  }
  function guardarPago() {
    const monto = Number(String(pago.monto).replace(/[^\d.]/g, ""));
    if (!monto) return avisar("Escribe cuánto pagó.");
    // V120 (maqueta V124, "17"): cada pago lleva su No. de factura.
    const pg = { id: nuevoId(), fecha: pago.fecha || hoyISO(), monto, forma: pago.forma, factura: String(pago.factura || "").trim(), nota: pago.nota || "", por: yo.corto, conciliado: false };
    const pagos = [...(est.pagos || []), pg];
    const nuevoDebe = est.precio == null ? null : Math.max(0, Number(est.precio) - pagos.reduce((a, x) => a + Number(x.monto || 0), 0));
    cambiar({ pagos }, `Pago de ${rd(monto)} (${pg.forma})`, null, nuevoDebe == null ? rd(monto) : `Debe ${rd(nuevoDebe)}`);
    setPago(null);
    // V119 (maqueta V123, "295": "que salga opción de enviar al momento de que el cliente pague por completo").
    const antesDebe = debe(est);
    if (nuevoDebe === 0 && antesDebe != null && antesDebe > 0 && manualCurso && !etapas.manual) setOfrecerManual(true);
  }
  const manualCurso = c?.info?.manual?.ruta ? c.info.manual : null;
  async function mandarManual() {
    setConfManual(false);
    setOfrecerManual(false);
    setMandandoManual(true);
    const r = await ops.enviarManual(est);
    setMandandoManual(false);
    if (!r) return;
    if (r.via === "whatsapp" && r.url) {
      const msj = `Hola ${String(b.nombre || "").trim().split(/\s+/)[0]}, aquí tienes el manual del curso ${est.curso || c?.nombre || ""} para que vayas estudiando: ${r.url}`;
      window.open(linkWhatsApp(b.cel, msj), "_blank", "noopener");
    }
    cambiar({ etapas: { ...etapas, manual: { ...sello, via: r.via } } }, "Mandó el manual del curso", null, r.via === "correo" ? "Por correo" : "Por WhatsApp");
    avisar(r.via === "correo" ? "Manual enviado por correo" : "Se abrió WhatsApp con el link del manual");
  }
  async function subir(e, tipo) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setSubiendo(tipo);
    const ruta = await ops.subirArchivo(est, f, tipo);
    setSubiendo("");
    if (!ruta) return;
    if (tipo === "comprobante") {
      cambiar({ comprobantes: [...(est.comprobantes || []), { ruta, nombre: f.name, en: new Date().toISOString(), via: "app", por: yo.corto }] }, "Subió un comprobante", null, f.name);
    } else {
      await ops.cambiarBuzo(b, tipo === "foto" ? { foto: ruta } : { docFoto: ruta }, `Subió ${tipo === "foto" ? "la foto" : "la cédula"}: ${b.nombre}`);
      if (((est.pasos || {})[tipo === "foto" ? "foto" : "identificacion"] || "pendiente") === "pendiente") marcarPaso(tipo === "foto" ? "foto" : "identificacion", "listo");
    }
    // V121: la copia en el Drive, sola (un momento después, cuando ya está guardado).
    setTimeout(() => ops.copiaDrive(est).then(() => setDriveVer((n) => n + 1)), 1500);
  }
  function avisarWA() {
    window.open(linkWhatsApp(b.cel, mensajeCertificacion(est, b)), "_blank", "noopener");
    // V55: avisarle lo deja terminado; no hay tarjeta que buscar ("87").
    if (est.estado === "certificacion") cambiar({ estado: "entregada", etapas: { ...etapas, avisado: sello } }, "Le avisó por WhatsApp que su certificación está lista", "Certificación lista", "Avisado");
  }

  return (
    <>
      <Atras onClick={() => ir("estudiantes")}>Estudiantes</Atras>
      {/* V59 ("145"/"159"): en lista de espera ya no parece un perfil de alguien que
          tomó el curso; arriba dice claro lo que quiere tomar y qué se puede hacer. */}
      <h1 className="page-title" style={{ margin: "4px 0 2px" }}>
        {b.nombre}
      </h1>
      {/* V68 ("19. A"): el celular chiquito al lado del nombre; al tocarlo abre WhatsApp (como en Buceos). */}
      {b.cel && (
        <a className="ce-cel-nombre" href={linkWhatsApp(b.cel, "")} target="_blank" rel="noreferrer">
          <IconoWA /> {formatoCel(b.cel)}
        </a>
      )}
      {/* V121 (maqueta V126, "1. A"): una sola línea con el curso y el día, y "Cambiar"
          (lo que hacía "Editar" de la tarjeta "Datos del curso", que ya no sale). Sin la
          escuela (siempre SNSI) ni "se registró por el link". */}
      {!enEspera && !editCurso && (
        <div className="ce-curso-linea">
          <span>
            <b>{est.curso}</b>
            {fecha ? ` · ${fechaCursoCorta(fecha.inicio)}` : owdJunto ? "" : est.fechaInicio ? ` · ${fechaCorta(est.fechaInicio)}` : ""}
          </span>
          {p.estudiantes && (["curso", "espera"].includes(est.estado) || yo.esTitular) && (
            <button type="button" className="btn secondary vj-mini" onClick={() => setEditCurso(true)}>
              Cambiar
            </button>
          )}
        </div>
      )}
      {/* V122 (maqueta V135): los avisos de este estudiante, como en la página del curso. */}
      {!enEspera && est.estado !== "cancelado" && avisosFicha.length > 0 && (
        <div className="ce-linea" style={{ marginTop: 8 }}>
          {avisosFicha.map(([t, k]) => (
            <span key={t} className={`ce-av ${k}`} style={{ cursor: "default" }}>
              {t}
            </span>
          ))}
        </div>
      )}
      {editCurso && (
        <div className="ce-etapa" style={{ marginTop: 10 }}>
          <h4>Cambiar curso, fecha o instructor</h4>
          <EditarCurso db={db} est={est} cambiar={cambiar} cerrar={() => setEditCurso(false)} />
        </div>
      )}
      {owdJunto && (
        <button type="button" className="ce-chip nx ce-junto" onClick={() => ir(`curso:${owdJunto.fechaId}`)}>
          Con el {owdJunto.curso}
          {inicioOwd ? ` del ${fechaCursoCorta(inicioOwd)}` : ""} · teoría por cuadrar con el instructor ›
        </button>
      )}
      {nitroxJunto && (
        <button type="button" className="ce-chip nx ce-junto" onClick={() => ir(`estudiante:${nitroxJunto.id}`)}>
          + Nitrox · ver su Nitrox ›
        </button>
      )}

      {est.estado === "cancelado" ? (
        <div className="aviso-box" style={{ marginTop: 10 }}>
          Dado de baja de este curso.{" "}
          {p.estudiantes && (
            <button className="btn secondary vj-mini" onClick={() => cambiar({ estado: "curso" }, "Reabrió el curso", "Dado de baja", "En curso")}>
              Reabrir
            </button>
          )}
        </div>
      ) : (
        <>
        {/* V55: en lista de espera (curso sin fecha o fecha llena, "65"). */}
        {est.estado === "espera" && (
          <div className="ce-quiere">
            <div className="ce-quiere-k">Quiere tomar</div>
            <b className="ce-quiere-c">{est.curso}</b>
            <div className="hint-text" style={{ margin: 0 }}>
              Todavía no tiene fecha · {est.via === "link" ? "se anotó por el link" : "lo anotaron"}
              {est.creadoEn ? ` el ${fechaCorta(String(est.creadoEn).slice(0, 10))}` : ""}
            </div>
            {/* V68 ("15"): el correo de lista de espera que le llegó. */}
            {est.etapas?.correo_espera && (
              <div className="ce-dato" style={{ marginTop: 6 }}>
                <span>Correo de lista de espera</span>
                <span className="ce-chip ok">Enviado · {fechaCorta(String(est.etapas.correo_espera.en).slice(0, 10))}</span>
              </div>
            )}
            {/* V61 ("199", opción A de la maqueta V60): cada curso con cupo
                como una fila, con "Pasarlo aquí". */}
            {p.estudiantes && fechasLibres.length > 0 && (
              <>
                <div className="ce-quiere-sub">Pasarlo a un curso:</div>
                {fechasLibres.map((f) => {
                  const [, m, dd] = f.inicio.split("-").map(Number);
                  return (
                    <div key={f.id} className="ce-quiere-curso">
                      <span className="ce-fcaja chica">
                        <small>lun</small>
                        <b>{dd}</b>
                        <small>{["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][m - 1]}</small>
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <b>{c?.nombre || est.curso}</b>
                        <span className="hint-text" style={{ display: "block", margin: 0 }}>
                          {textoCupo(db, f)}
                          {f.instructor ? ` · ${f.instructor}` : ""}
                        </span>
                      </span>
                      <button
                        className="btn btn-primary vj-mini"
                        onClick={() => cambiar({ estado: "curso", fechaId: f.id, fechaInicio: f.inicio, ...(est.instructor ? {} : f.instructor ? { instructor: f.instructor } : {}) }, "Lo pasó a una fecha", "Lista de espera", fechaCursoCorta(f.inicio))}
                      >
                        Pasarlo aquí
                      </button>
                    </div>
                  );
                })}
              </>
            )}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
              {p.cursos && !fechasLibres.length && (
                <button className="btn secondary vj-mini" onClick={() => ir("cursos")}>
                  Crear un curso
                </button>
              )}
              {b.cel && (
                <a className="btn vj-mini ce-wa-verde" href={linkWhatsApp(b.cel, "")} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                  <IconoWA /> Escribirle por WhatsApp
                </a>
              )}
              {b.docFoto && p.documentos && (
                <button className="btn secondary vj-mini" onClick={() => ops.verArchivo(b.docFoto)}>
                  Ver cédula
                </button>
              )}
            </div>
          </div>
        )}
        {!enEspera && <div className="ce-pasos">
          {ETAPAS.map((e, i) => (
            <div key={e.k} className={`ce-paso${i < idx ? " ok" : i === idx ? " ya" : ""}`}>
              <i>{i < idx ? <IconCheck size={13} /> : i + 1}</i>
              {e.t}
            </div>
          ))}
        </div>}
        </>
      )}

      {/* V121 (maqueta V126, "3. ok"): lo que aceptó y marcó en el link al registrarse. */}
      <DeclaracionSalud est={est} etapas={etapas} puede={p.estudiantes} marcar={() => cambiar({ etapas: { ...etapas, certMedico: sello } }, "Recibió el certificado médico", "Pendiente", "Recibido")} />
      {!enEspera && est.estado !== "cancelado" && <RecordEntrenamiento db={db} est={est} b={b} c={c} fecha={fecha} />}

      {/* V57 ("122. ok"): en lista de espera no salen los pasos del curso; la ficha es como un perfil. */}
      {!enEspera && (<>
      {/* ---------------------------------------------------- 1. El curso */}
      <div className="ce-etapa">
        <h4>
          1. El curso
          <span className="ce-chip curso">
            {pasosDe(est, c).filter((x) => ["listo", "na"].includes((est.pasos || {})[x.k])).length} de {pasosDe(est, c).length} listos
          </span>
        </h4>
        {pasosDe(est, c).map((x) => {
          const v = (est.pasos || {})[x.k] || "pendiente";
          return (
            <Fragment key={x.k}>
            <div className="ce-ck">
              <span>
                {x.t}
                {/* "56. si, es posible que firme virtual?": la firma que hizo en el link. */}
                {x.k === "record" && est.firma && p.documentos && (
                  <button className="ce-firmo" onClick={() => ops.verArchivo(est.firma)}>
                    Firmó en el link · ver
                  </button>
                )}
              </span>
              <span className="ce-seg">
                {ESTADOS_PASO.map((o) => (
                  <button key={o.v} type="button" disabled={!p.estudiantes || est.estado !== "curso"} className={v === o.v ? o.v : ""} onClick={() => marcarPaso(x.k, o.v)}>
                    {o.t}
                  </button>
                ))}
              </span>
            </div>
              {tambien === x.k && (
                  <TambienParaOtros
                    key={`${est.id}-${x.k}`}
                    db={db}
                    est={est}
                    k={x.k}
                    ops={ops}
                    alCerrar={(n) => {
                      setTambien(null);
                      if (n) avisar(`${x.t}: también para ${n} estudiante${n === 1 ? "" : "s"}`);
                    }}
                  />
              )}
            </Fragment>
          );
        })}
        {/* V67 ("3"): sin "Ver montos", no sale lo del pago. */}
        {p.montos && <div className="ce-ck">
          Pago
          {pagoListo(est) ? <span className="ce-chip ok">Pagado</span> : est.precio == null ? <span className="ce-chip alm">Falta el precio</span> : <span className="ce-chip rojo">Debe {rd(debe(est))}</span>}
        </div>}
        {c?.llevaExamen !== false && (
          <div className="ce-ck">
            Examen
            <select value={est.examen} disabled={!p.estudiantes || est.estado !== "curso"} onChange={(e) => cambiar({ examen: e.target.value, etapas: { ...etapas, pasosEn: (({ examen: _x, ...r }) => (e.target.value === "aprobado" ? { ...r, examen: hoyISO() } : r))(etapas.pasosEn || {}) } }, "Examen", nombreExamen(est.examen), nombreExamen(e.target.value))}>
              {EXAMEN.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.t}
                </option>
              ))}
            </select>
          </div>
        )}
        {est.estado === "curso" && p.estudiantes && (
          <>
            <button
              className="btn btn-primary vj-btn"
              style={{ marginTop: 10 }}
              disabled={!listoParaAlmacen(est, c)}
              onClick={() => cambiar({ estado: "almacen", etapas: { ...etapas, mandado: sello } }, "Lo mandó a procesar", "En curso", "Pendiente procesar")}
            >
              Mandar a procesar
            </button>
            <div className="hint-text" style={{ marginTop: 6 }}>
              {falta.length ? `Falta: ${falta.join(", ")}.` : "Está todo listo."}
            </div>
          </>
        )}
        {etapas.mandado && <Hecho titulo="Mandado a procesar" sello={etapas.mandado} deshacer={deshacerDe("mandado")} aviso="Vuelve al paso 1 (Curso)." />}
      </div>

      </>)}
      {/* ---------------------------------------------------- Pago (V59: no en lista de espera; V67: solo con "Ver montos") */}
      {!enEspera && p.montos && (<>
      <div className="ce-etapa">
        <h4>
          Pago del curso
          {/* "57. es fijo pero hay veces que ... damos precios especiales". */}
          {c?.precio != null && est.precio != null && Number(est.precio) !== Number(c.precio) && <span className="ce-chip alm">Precio especial · normal {rd(c.precio)}</span>}
        </h4>
        <div className="ce-pago-top">
          <div>
            <b>{est.precio == null ? "—" : rd(est.precio)}</b>
            <span>Precio</span>
          </div>
          <div>
            <b>{rd(pagado(est))}</b>
            <span>Pagado</span>
          </div>
          <div className={debe(est) > 0 ? "debe" : ""}>
            <b>{debe(est) == null ? "—" : rd(debe(est))}</b>
            <span>Debe</span>
          </div>
        </div>
        {p.pagos && (
          <div className="ce-ck">
            Precio del curso
            <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input className="ce-input-corto" inputMode="numeric" value={precio} placeholder="RD$" onChange={(e) => setPrecio(e.target.value.replace(/[^\d.]/g, ""))} />
              {String(est.precio ?? "") !== precio && (
                <button className="btn secondary vj-mini" onClick={() => cambiar({ precio: precio === "" ? null : Number(precio) }, "Precio del curso", est.precio == null ? "—" : rd(est.precio), precio === "" ? "—" : rd(Number(precio)))}>
                  Guardar
                </button>
              )}
            </span>
          </div>
        )}
        {(est.pagos || []).map((x) => (
          <div key={x.id} className="ce-dato">
            <span>
              {fechaCorta(x.fecha)} · {x.forma}
              {x.factura ? ` · Factura ${x.factura}` : ""}
              {x.nota ? ` · ${x.nota}` : ""} · {x.por}
            </span>
            <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
              {rd(x.monto)}
              {p.conciliar ? (
                <button
                  className={`ce-concilia${x.conciliado ? " si" : ""}`}
                  title={x.conciliado ? "Confirmado" : "Marcar como confirmado"}
                  onClick={() => cambiar({ pagos: est.pagos.map((y) => (y.id === x.id ? { ...y, conciliado: !y.conciliado } : y)) }, x.conciliado ? "Quitó la confirmación de un pago" : "Confirmó un pago", null, rd(x.monto))}
                >
                  <IconCheck size={13} />
                </button>
              ) : (
                x.conciliado && <IconCheck size={13} />
              )}
              {yo.esTitular && (
                <QuitarMini
                  que="este pago"
                  alQuitar={() => cambiar({ pagos: est.pagos.filter((y) => y.id !== x.id) }, "Quitó un pago", `${rd(x.monto)} (${x.forma}, ${fechaCorta(x.fecha)})`, "Quitado")}
                />
              )}
            </span>
          </div>
        ))}
        {(est.comprobantes || []).length > 0 && (
          <div className="ce-docs">
            {est.comprobantes.map((x) => (
              <button key={x.ruta} className="ce-doc ok" onClick={() => ops.verArchivo(x.ruta)}>
                <IconEye size={15} /> Comprobante {fechaDeIso(x.en)}
                {x.via === "link" ? " (del link)" : ""}
              </button>
            ))}
          </div>
        )}
        {p.pagos &&
          (pago ? (
            <div className="ce-form">
              <div className="ce-form-fila">
                <label>
                  Monto (RD$)
                  <input inputMode="numeric" value={pago.monto} onChange={(e) => setPago({ ...pago, monto: e.target.value })} autoFocus />
                </label>
                <label>
                  Fecha
                  <input type="date" value={pago.fecha} onChange={(e) => setPago({ ...pago, fecha: e.target.value })} />
                </label>
              </div>
              <label>
                Forma de pago
                <select value={pago.forma} onChange={(e) => setPago({ ...pago, forma: e.target.value })}>
                  {FORMAS_PAGO.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label>
                No. de factura (opcional)
                <input value={pago.factura || ""} onChange={(e) => setPago({ ...pago, factura: e.target.value })} placeholder="Ej. B01000012" />
              </label>
              <label>
                Nota (opcional)
                <input value={pago.nota} onChange={(e) => setPago({ ...pago, nota: e.target.value })} placeholder="Ej. abono, facturado a nombre de…" />
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-primary vj-btn" onClick={guardarPago}>
                  Guardar pago
                </button>
                <button className="btn secondary vj-btn" onClick={() => setPago(null)}>
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <button className="btn btn-primary vj-btn" onClick={() => setPago({ monto: "", fecha: hoyISO(), forma: "Transferencia", factura: "", nota: "" })}>
                + Registrar pago
              </button>
              {/* V64 ("282"): el No. de factura. V120 (maqueta V124, "17"): ahora va dentro de
                  "Registrar pago"; aquí solo sale el que ya tenía el estudiante, para verlo o cambiarlo. */}
              {est.factura && <CampoFacturaEst est={est} cambiar={cambiar} puede={p.pagos || p.estudiantes} />}
              {/* V90 (maqueta v91, "5"): botón de ADM Cloud sin funcionar, solo para ver cómo quedará. */}
              {yo?.esTitular && (
                <button type="button" className="btn secondary vj-mini" disabled title="Próximamente: facturar en ADM Cloud" style={{ opacity: 0.55, cursor: "not-allowed" }}>
                  Facturar en ADM · Próximamente
                </button>
              )}
            </div>
          ))}
        {/* V119 (maqueta V123, "295. ok"): el manual del curso. */}
        {manualCurso && (p.estudiantes || p.pagos) && (
          <>
            {ofrecerManual && (
              <div className="ce-manual-aviso">
                <b>{String(b.nombre || "").trim().split(/\s+/)[0]} ya pagó completo.</b>
                <div>¿Le mandas el manual de {est.curso || c?.nombre}?</div>
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button className="btn btn-primary vj-btn" disabled={mandandoManual} onClick={mandarManual}>
                    Enviar manual
                  </button>
                  <button className="btn secondary vj-btn" onClick={() => setOfrecerManual(false)}>
                    Ahora no
                  </button>
                </div>
              </div>
            )}
            <div className="ce-dato">
              <span>Manual del curso</span>
              <span>{etapas.manual ? `Enviado ${cuando(etapas.manual)}${etapas.manual.via === "whatsapp" ? " · WhatsApp" : " · correo"}` : "No enviado"}</span>
            </div>
            {confManual ? (
              <div className="ce-manual-aviso">
                <b>Todavía le falta pagar {rd(debe(est))}.</b>
                <div>¿Mandar el manual igual?</div>
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button className="btn btn-primary vj-btn" disabled={mandandoManual} onClick={mandarManual}>
                    Sí, mandarlo
                  </button>
                  <button className="btn secondary vj-btn" onClick={() => setConfManual(false)}>
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              !ofrecerManual && (
                <button className="btn secondary vj-btn" style={{ marginTop: 6 }} disabled={mandandoManual} onClick={() => (debe(est) > 0 ? setConfManual(true) : mandarManual())}>
                  {mandandoManual ? "Mandando…" : etapas.manual ? "Volver a mandar el manual" : "Enviar manual"}
                </button>
              )
            )}
          </>
        )}
      </div>

      {!enEspera && (<>
      </>)}
      {/* ---------------------------------------------------- 2. Pendiente procesar (antes "Almacén" y "Procesando"; V67 "2. B") */}
      <div className={`ce-etapa${idx < 1 ? " gris" : ""}`}>
        <h4>
          2. Pendiente procesar {idx > 1 && <IconCheck size={16} />}
        </h4>
        {idx < 1 ? (
          <div className="hint-text">Procesado (No. de certificación)</div>
        ) : (
          <>
            {/* V121 (maqueta V126, "4. ok": "todo el proceso en el app"): sin "Lo recibí" ni
                "Lo subí al Drive"; queda el No. de certificación. La copia en el Drive la
                hace el app sola. Lo que ya estaba marcado se sigue viendo. */}
            {etapas.recibido && <Hecho titulo="Recibido para procesar" sello={etapas.recibido} />}
            {etapas.drive && <Hecho titulo="Subido al Drive" sello={etapas.drive} />}
            {etapas.procesado ? (
                <Hecho titulo="Procesado" sello={etapas.procesado} extra={est.numeroCert ? `No. ${est.numeroCert}` : ""} deshacer={deshacerDe("procesado")} aviso="Vuelve a quedar pendiente; el No. de certificación se queda escrito." />
              ) : (
                p.almacen && (
                  <div className="ce-ck">
                    No. de certificación
                    <span style={{ display: "flex", gap: 6 }}>
                      <input className="ce-input-corto" style={{ width: 150 }} value={cert} onChange={(e) => setCert(e.target.value.toUpperCase())} placeholder="OWD2139…" />
                      <button
                        className="btn btn-primary vj-mini"
                        disabled={!cert.trim()}
                        onClick={async () => {
                          await cambiar({ numeroCert: cert.trim(), etapas: { ...etapas, procesado: sello } }, "Lo procesó", null, `No. ${cert.trim()}`);
                          // "53. si y viceversa": su nivel en Buceos se pone solo.
                          await ops.cambiarBuzo(b, { agencia: est.escuela || b.agencia, cert: cert.trim(), ...(NIVELES.includes(est.curso) ? { nivel: est.curso } : {}) });
                        }}
                      >
                        Procesado
                      </button>
                    </span>
                  </div>
                )
              )}
            {etapas.procesado && est.estado === "almacen" && p.almacen && (
              <button className="btn btn-primary vj-btn" style={{ marginTop: 8 }} onClick={() => cambiar({ estado: "certificacion", etapas: { ...etapas, cert: sello } }, "Llegó la certificación", "Pendiente procesar", "Certificación")}>
                Llegó la certificación
              </button>
            )}
          </>
        )}
        <CopiaDrive buzoId={b.id} est={est} ops={ops} ver={driveVer} />
      </div>

      {/* ---------------------------------------------------- 3-5 */}
      <div className={`ce-etapa${idx < 2 ? " gris" : ""}`}>
        <h4>3. Certificación {idx > 2 && <IconCheck size={16} />}</h4>
        {etapas.cert ? <Hecho titulo="Llegó la certificación" sello={etapas.cert} deshacer={deshacerDe("cert")} aviso="Vuelve a Pendiente procesar." /> : <div className="hint-text">Cuando llegue, se marca aquí.</div>}
      </div>
      <div className={`ce-etapa${idx < 2 ? " gris" : ""}`}>
        <h4>4. Avisarle {idx >= 3 && <IconCheck size={16} />}</h4>
        {idx >= 2 && p.entregar && b.cel && (
          <>
            <button className="btn vj-btn ce-wa" onClick={avisarWA}>
              <IconoWA on /> {etapas.avisado ? "Volver a avisar por WhatsApp" : "Avisar por WhatsApp"}
            </button>
            {!etapas.avisado && <div className="hint-text" style={{ marginTop: 6 }}>Abre WhatsApp con el mensaje listo y queda guardado quién avisó y cuándo.</div>}
          </>
        )}
        {idx >= 2 && !b.cel && <div className="hint-text">No tiene celular guardado. Ponlo en Sus datos.</div>}
        {etapas.avisado && <Hecho titulo="Le avisaron" sello={etapas.avisado} deshacer={deshacerDe("avisado")} aviso="Vuelve a Certificación." />}
        {/* V55: sin "La recogió" ("87": le llega un correo de la escuela). */}
        {etapas.entregada && <Hecho titulo="La recogió" sello={etapas.entregada} />}
        {idx < 2 && <div className="hint-text">Avisar por WhatsApp (le llega un correo de {est.escuela || "la escuela"} con sus datos para entrar a su app).</div>}
      </div>

      {/* ---------------------------------------------------- Pago instructor */}
      <div className="ce-etapa">
        <h4>Pago al instructor</h4>
        <div className="ce-dato">
          <span>Instructor</span>
          <span>{est.instructor || "—"}</span>
        </div>
        {/* V95 (maqueta v95, aprobada): se puede deshacer, y "Marcar pagado" espera a que
            termine el curso (pasos y examen; el pago del estudiante no cuenta). */}
        {etapas.pago_instructor ? (
          <Hecho
            titulo="Pagado"
            sello={etapas.pago_instructor}
            pregunta="¿Deshacer el pago al instructor?"
            deshacer={p.pago_instructor ? () => cambiar({ etapas: sinEtapa("pago_instructor") }, `Deshizo el pago al instructor${est.instructor ? ` (${est.instructor})` : ""}`, `Pagado ${cuando(etapas.pago_instructor)}`, "Pendiente") : null}
          />
        ) : (
          p.pago_instructor && (
            <>
              <button className="btn secondary vj-btn" style={{ marginTop: 8 }} disabled={faltaCl.length > 0} onClick={() => cambiar({ etapas: { ...etapas, pago_instructor: sello } }, `Pagó al instructor${est.instructor ? ` (${est.instructor})` : ""}`)}>
                Marcar pagado
              </button>
              {faltaCl.length > 0 && (
                <div className="hint-text" style={{ marginTop: 6 }}>
                  Se puede marcar cuando termine el curso (teorías, práctica y examen). Le falta: {faltaCl.join(", ")}.
                </div>
              )}
            </>
          )
        )}
      </div>

      </>)}
      {/* ---------------------------------------------------- Seguimiento */}
      {/* V65 ("292"): "Seguimiento de contacto", como el de Interesados: en qué va
          (sale solo de lo último), la historia, y para anotar: qué pasó, un
          comentario y cuándo volver a escribirle. Sin los mensajes rápidos. */}
      {/* V121 (maqueta V126, "2. ok": "no pinta nada dentro del estudiante"): ya no sale en la
          ficha del estudiante; se queda en Interesados. Lo anotado sigue en la bitácora. */}

      {/* ---------------------------------------------------- Sus datos */}
      <div className="ce-etapa">
        <h4>
          Sus datos
          {p.estudiantes && !editDatos && (
            <button className="btn secondary vj-mini" onClick={() => setEditDatos(true)}>
              <IconEdit size={14} /> Editar
            </button>
          )}
        </h4>
        {editDatos ? (
          <EditarDatos b={b} ops={ops} cerrar={() => setEditDatos(false)} />
        ) : (
          <>
            {/* V60 ("164"): lo que dejó en el link "Me interesa", ligado a la persona. */}
            {interesesDe(db, b).length > 0 && (
              <div className="ce-dato ce-le-interesa">
                <span>Le interesa</span>
                <span>
                  {interesesDe(db, b).map((i, k) => (
                    <a key={i.id} className="vj-link" onClick={() => ir("interesados")}>
                      {k ? " · " : ""}
                      {i.curso || "Información"}
                      {i.creadoEn ? ` (${fechaCorta(String(i.creadoEn).slice(0, 10))})` : ""}
                    </a>
                  ))}
                </span>
              </div>
            )}
            {/* V62 ("229"): si es menor de edad, quién lo registró por el link. */}
            {b.tutor && (
              <div className="ce-dato">
                <span>Menor de edad</span>
                <span>
                  Lo registró {b.tutor.nombre}
                  {b.tutor.parentesco ? ` (${String(b.tutor.parentesco).toLowerCase()})` : ""}
                  {b.tutor.doc ? ` · ${b.tutor.tipoDoc === "pasaporte" ? "pasaporte" : "cédula"} ${b.tutor.doc}` : ""}
                </span>
              </div>
            )}
            <div className="ce-dato">
              <span>{b.tutor ? "Celular (del adulto)" : "Celular"}</span>
              <span>{b.cel ? formatoCel(b.cel) : "—"}</span>
            </div>
            <div className="ce-dato">
              <span>Correo</span>
              <span>{b.correo || "—"}</span>
            </div>
            <div className="ce-dato">
              <span>{b.pasaporte && !b.doc ? "Pasaporte" : "Cédula"}</span>
              <span>{b.doc || b.pasaporte || "—"}</span>
            </div>
            <div className="ce-dato">
              <span>Nació</span>
              <span>{b.nac ? `${fechaCorta(b.nac)} de ${b.nac.slice(0, 4)} (${edad(b.nac)} años)` : "—"}</span>
            </div>
            {"lugar" in b && <LugarNacimiento b={b} p={p} ops={ops} yo={yo} auto={esOwd(c?.nombre || est.curso)} />}
            <div className="ce-dato">
              <span>Dirección</span>
              <span>{b.direccion || "—"}</span>
            </div>
            <div className="ce-dato">
              <span>Emergencia</span>
              <span>{b.emergencia || "—"}</span>
            </div>
            <div className="ce-dato">
              <span>Buceos antes del curso</span>
              <span>{est.buceosPrevios ?? "—"}</span>
            </div>
          </>
        )}
        <div className="ce-docs">
          {[
            { k: "foto", t: "Foto", ruta: b.foto },
            { k: "cedula", t: "Cédula", ruta: b.docFoto },
          ].map((d) =>
            d.ruta && p.documentos ? (
              <button key={d.k} className="ce-doc ok" onClick={() => ops.verArchivo(d.ruta)}>
                <IconEye size={15} /> {d.t}
              </button>
            ) : d.ruta ? (
              // V67 ("3"): sin "Ver documentos" se sabe que está, pero no se abre.
              <span key={d.k} className="ce-doc ok" title="No tienes permiso para ver documentos">
                <IconCheck size={15} /> {d.t}
              </span>
            ) : p.estudiantes ? (
              <label key={d.k} className="ce-doc" style={{ cursor: "pointer" }}>
                <IconCamera size={15} /> {subiendo === d.k ? "Subiendo…" : `Subir ${d.t.toLowerCase()}`}
                {/* V54: la cédula también en PDF o HEIC (nota 1-nov). */}
                <input type="file" accept={d.k === "cedula" ? "image/*,application/pdf,.heic,.heif" : "image/*"} hidden onChange={(e) => subir(e, d.k)} />
              </label>
            ) : (
              <span key={d.k} className="ce-doc">
                Sin {d.t.toLowerCase()}
              </span>
            )
          )}
          {est.firma && p.documentos && (
            <button className="ce-doc ok" onClick={() => ops.verArchivo(est.firma)}>
              <IconEye size={15} /> Firma
            </button>
          )}
        </div>
      </div>

      {/* ---------------------------------------------------- Cancelar / borrar */}
      {/* V64 ("290"): en lista de espera no hay curso que cancelar. */}
      {/* V67 ("3"): con el permiso "Cancelar cursos". */}
      {/* V95 (maqueta v95, "7. B"): antes "Cancelar este curso" (sonaba a que se cancelaba
          para todos). Solo saca a este estudiante, con confirmación. */}
      {p.cancelar &&
        est.estado === "curso" &&
        (baja ? (
          <div className="ce-gp-panel" style={{ marginTop: 12 }}>
            <h3>¿Dar de baja a {b.nombre} de este curso?</h3>
            <div className="hint-text" style={{ marginTop: 2 }}>
              Su cupo queda libre. Lo puedes reabrir después. Queda anotado en la bitácora.
            </div>
            <div className="ce-gp-pie">
              <button
                type="button"
                className="btn ce-gp-boton"
                onClick={() => {
                  setBaja(false);
                  cambiar({ estado: "cancelado" }, "Lo dio de baja del curso", nombreEtapa(est.estado), "Dado de baja");
                }}
              >
                Sí, dar de baja
              </button>
              <button type="button" className="btn secondary" onClick={() => setBaja(false)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button className="btn secondary vj-mini" style={{ marginTop: 12 }} onClick={() => setBaja(true)}>
            Dar de baja del curso
          </button>
        ))}
      {/* V67 ("3"): con el permiso "Borrar estudiantes" (antes, solo el Titular). */}
      {p.borrar && (
        <div className="vj-borrar" style={{ marginTop: 14 }}>
          {borrar ? (
            <>
              <b>Borrar este estudiante</b>
              <div className="hint-text">Se borra este curso con sus pagos y su seguimiento. La persona se queda en Buzos. Queda en la bitácora.</div>
              <input className="ce-input" placeholder="Motivo" value={borrar.motivo} onChange={(e) => setBorrar({ ...borrar, motivo: e.target.value })} />
              <input className="ce-input" placeholder="Escribe BORRAR" value={borrar.conf} onChange={(e) => setBorrar({ ...borrar, conf: e.target.value })} style={{ marginTop: 6 }} />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button
                  className="btn vj-btn vj-rojo"
                  disabled={!borrar.motivo.trim() || borrar.conf.trim().toUpperCase() !== "BORRAR"}
                  onClick={async () => (await ops.borrarEst(est, borrar.motivo.trim(), b.nombre)) && (avisar("Estudiante borrado"), ir("estudiantes"))}
                >
                  Borrar
                </button>
                <button className="btn secondary vj-btn" onClick={() => setBorrar(null)}>
                  Cancelar
                </button>
              </div>
            </>
          ) : (
            <button className="btn secondary vj-mini vj-rojo-txt" onClick={() => setBorrar({ motivo: "", conf: "" })}>
              Borrar este estudiante…
            </button>
          )}
        </div>
      )}

      {/* V64 ("291"): la bitácora cerrada; se abre con el botón. V67: con "Ver la bitácora". */}
      {p.bitacora && <button type="button" className="ce-bit-btn" onClick={() => setVerBitacora((x) => !x)}>
        <span>Bitácora de este estudiante ({db.bitacora.filter((x) => x.estudianteId === est.id).length})</span>
        <span>{verBitacora ? "▾" : "▸"}</span>
      </button>}
      {p.bitacora && verBitacora && (
      <div className="card" style={{ padding: "4px 14px" }}>
        {db.bitacora
          .filter((x) => x.estudianteId === est.id)
          .slice(0, 30)
          .map((x) => (
            <div key={x.id} className="ce-nota">
              {x.texto}
              {(x.antes || x.despues) && (
                <div className="hint-text" style={{ margin: 0 }}>
                  {x.antes || "—"} → {x.despues || "—"}
                </div>
              )}
              <small>
                {x.quien} · {fechaDeIso(x.cuando)}
              </small>
            </div>
          ))}
        {!db.bitacora.some((x) => x.estudianteId === est.id) && <div className="hint-text" style={{ padding: "10px 0" }}>Nada todavía.</div>}
      </div>
      )}
    </>
  );
}

// V64 ("282"): el No. de factura del pago del curso, con su campo al lado.
function CampoFacturaEst({ est, cambiar, puede }) {
  const [v, setV] = useState(est.factura || "");
  const [editando, setEditando] = useState(!est.factura);
  if (!("factura" in est)) return <span className="hint-text">Para el No. de factura falta correr el SQL de la V64 en Supabase.</span>;
  if (!editando)
    return (
      <span className="ce-factura">
        <span>
          Factura <b>{est.factura}</b>
        </span>
        {puede && (
          <button type="button" className="btn secondary vj-mini" onClick={() => setEditando(true)}>
            Cambiar
          </button>
        )}
      </span>
    );
  return (
    <span className="ce-factura">
      <label>No. de factura</label>
      <input className="ce-input-corto" value={v} onChange={(e) => setV(e.target.value)} placeholder="Ej. B0100001234" disabled={!puede} />
      {puede && v.trim() !== (est.factura || "") && (
        <button type="button" className="btn secondary vj-mini" onClick={() => (cambiar({ factura: v.trim() }, "No. de factura", est.factura || "—", v.trim() || "—"), setEditando(!v.trim()))}>
          Guardar
        </button>
      )}
    </span>
  );
}

function EditarDatos({ b, ops, cerrar }) {
  const [f, setF] = useState({ nombre: b.nombre, doc: b.doc, pasaporte: b.pasaporte, cel: b.cel ? formatoCel(b.cel) : "", correo: b.correo, nac: b.nac, direccion: b.direccion, emergencia: b.emergencia });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  async function guardar() {
    if (!f.nombre.trim()) return;
    const cambios = { ...f, nombre: f.nombre.trim(), doc: f.doc ? formatoCedula(f.doc) : "", cel: soloDigitos(f.cel) };
    await ops.cambiarBuzo(b, cambios, `Editó los datos de ${f.nombre.trim()}`);
    cerrar();
  }
  return (
    <div className="ce-form">
      <label>
        Nombre completo
        <input value={f.nombre} onChange={(e) => set("nombre", e.target.value)} />
      </label>
      <div className="ce-form-fila">
        <label>
          Cédula
          <input value={f.doc} onChange={(e) => set("doc", e.target.value)} placeholder="000-0000000-0" />
        </label>
        <label>
          Pasaporte
          <input value={f.pasaporte} onChange={(e) => set("pasaporte", e.target.value)} />
        </label>
      </div>
      <div className="ce-form-fila">
        <label>
          Celular
          <CampoCel value={f.cel} onChange={(v) => set("cel", v)} />
        </label>
        <label>
          Fecha de nacimiento
          <FechaNacimiento value={f.nac} onChange={(v) => set("nac", v)} />
        </label>
      </div>
      <label>
        Correo
        <input value={f.correo} onChange={(e) => set("correo", e.target.value)} />
      </label>
      <label>
        Dirección
        <input value={f.direccion} onChange={(e) => set("direccion", e.target.value)} />
      </label>
      <label>
        Contacto de emergencia
        <input value={f.emergencia} onChange={(e) => set("emergencia", e.target.value)} placeholder="Nombre, celular y qué es suyo" />
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn btn-primary vj-btn" onClick={guardar}>
          Guardar
        </button>
        <button className="btn secondary vj-btn" onClick={cerrar}>
          Cancelar
        </button>
      </div>
      <div className="hint-text">Estos datos son los mismos que salen en Buzos de Buceos.</div>
    </div>
  );
}

function EditarCurso({ db, est, cambiar, cerrar }) {
  // V55: la fecha se escoge de las fechas del curso, o lista de espera, u otra a mano.
  const [f, setF] = useState({ cursoId: est.cursoId || "", escuela: est.escuela, instructor: est.instructor, fechaInicio: est.fechaInicio, cual: est.estado === "espera" ? "espera" : est.fechaId || "mano" });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const curso = db.cursos.find((c) => c.id === f.cursoId);
  const fechas = curso ? fechasDe(db, curso.id) : [];
  function guardar() {
    const cambios = { escuela: ESCUELAS.length === 1 ? ESCUELAS[0] : f.escuela, instructor: f.instructor };
    if (f.cual === "espera") Object.assign(cambios, { fechaId: null, fechaInicio: "", estado: "espera" });
    else if (f.cual === "mano") Object.assign(cambios, { fechaId: null, fechaInicio: f.fechaInicio, ...(est.estado === "espera" ? { estado: "curso" } : {}) });
    else {
      const fe = fechas.find((x) => x.id === f.cual) || (db.fechas || []).find((x) => x.id === f.cual);
      if (fe) Object.assign(cambios, { fechaId: fe.id, fechaInicio: fe.inicio, ...(est.estado === "espera" ? { estado: "curso" } : {}), ...(!f.instructor && fe.instructor ? { instructor: fe.instructor } : {}) });
    }
    if (curso && curso.id !== est.cursoId) {
      // Al cambiar de curso, los pasos que ya estaban listos se quedan.
      const nuevos = pasosIniciales(curso);
      for (const k of Object.keys(nuevos)) if (nuevos[k] === "pendiente" && ["listo", "na"].includes((est.pasos || {})[k])) nuevos[k] = est.pasos[k];
      Object.assign(cambios, { cursoId: curso.id, curso: curso.nombre, pasos: nuevos, precio: est.precio ?? curso.precio });
    }
    cambiar(cambios, "Editó los datos del curso", est.curso, curso?.nombre || est.curso);
    cerrar();
  }
  return (
    <div className="ce-form">
      <label>
        Curso
        <select value={f.cursoId} onChange={(e) => set("cursoId", e.target.value)}>
          {!f.cursoId && <option value="">{est.curso}</option>}
          {db.cursos
            .filter((c) => c.activo || c.id === est.cursoId)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
        </select>
      </label>
      <div className="ce-form-fila">
        {ESCUELAS.length > 1 && (
          <label>
            Escuela
            <select value={f.escuela} onChange={(e) => set("escuela", e.target.value)}>
              <option value="">—</option>
              {ESCUELAS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Fecha
          <select value={f.cual} onChange={(e) => set("cual", e.target.value)}>
            {est.fechaId && !fechas.some((x) => x.id === est.fechaId) && (db.fechas || []).some((x) => x.id === est.fechaId) && (
              <option value={est.fechaId}>{fechaCursoCorta((db.fechas || []).find((x) => x.id === est.fechaId).inicio)}</option>
            )}
            {fechas.map((x) => (
              <option key={x.id} value={x.id}>
                {fechaCursoCorta(x.inicio)} {x.inicio.slice(0, 4)} · {textoCupo(db, x)}
              </option>
            ))}
            {/* V101 ("53. sí"): ya no hay lista de espera; solo sale si ya estaba así (p. ej. el Nitrox que se agregó con Open Water). */}
            {est.estado === "espera" && <option value="espera">Sin fecha (como está ahora)</option>}
            <option value="mano">Otra fecha (escribirla)</option>
          </select>
        </label>
        {f.cual === "mano" && (
          <label>
            Fecha de inicio
            <input type="date" value={f.fechaInicio} onChange={(e) => set("fechaInicio", e.target.value)} />
          </label>
        )}
      </div>
      <label>
        Instructor
        <select value={f.instructor} onChange={(e) => set("instructor", e.target.value)}>
          <option value="">—</option>
          {db.instructores
            .filter((i) => i.activo || i.nombre === est.instructor)
            .map((i) => (
              <option key={i.id}>{i.nombre}</option>
            ))}
        </select>
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn btn-primary vj-btn" onClick={guardar}>
          Guardar
        </button>
        <button className="btn secondary vj-btn" onClick={cerrar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

// V65 ("292"): el seguimiento de contacto del estudiante.
const TIPOS_CONTACTO = [
  { k: "escribi", t: "Le escribí" },
  { k: "llame", t: "Le llamé" },
  { k: "no_contesta", t: "No contesta" },
  { k: "confirmo", t: "Confirmó" },
  { k: "otra_fecha", t: "Pidió otra fecha" },
  { k: "sin_wa", t: "No tiene WhatsApp" },
];
const tipoContacto = (k) => TIPOS_CONTACTO.find((x) => x.k === k)?.t || null;
function SeguimientoContacto({ est, yo, puede, cambiar }) {
  const [tipo, setTipo] = useState("");
  const [texto, setTexto] = useState("");
  const [proxima, setProxima] = useState("");
  const lista = est.seguimiento || [];
  const ultimo = lista.find((x) => x.tipo) || null;
  const proximaFecha = lista.find((x) => x.proxima)?.proxima || null;
  function guardar() {
    const t = texto.trim();
    if (!tipo && !t) return;
    const entrada = { ...(tipo ? { tipo } : {}), texto: t, por: yo.corto, en: new Date().toISOString(), ...(proxima ? { proxima } : {}) };
    cambiar({ seguimiento: [entrada, ...lista] }, "Seguimiento de contacto", null, [tipoContacto(tipo), t].filter(Boolean).join(": "));
    setTipo("");
    setTexto("");
    setProxima("");
  }
  return (
    <div className="ce-etapa">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <h4 style={{ margin: 0 }}>Seguimiento de contacto</h4>
        {ultimo && <span className={`ce-seg-estado ${ultimo.tipo}`}>{tipoContacto(ultimo.tipo)}</span>}
      </div>
      {proximaFecha && <div className="hint-text" style={{ marginTop: 4 }}>Volver a escribirle el {fechaCorta(proximaFecha)}</div>}
      {lista.length > 0 && (
        <div className="ce-seg-hist">
          {lista.map((x, i) => (
            <div key={i}>
              <b>{tipoContacto(x.tipo) || x.texto}</b>
              <small>
                {[x.por, fechaDeIso(x.en)].filter(Boolean).join(" · ")}
                {x.tipo && x.texto ? ` · "${x.texto}"` : ""}
                {yo.esTitular && (
                  <>
                    {" "}
                    <QuitarMini que="esta nota" alQuitar={() => cambiar({ seguimiento: lista.filter((_, j) => j !== i) }, "Quitó una nota de seguimiento", x.texto || tipoContacto(x.tipo), "Quitada")} />
                  </>
                )}
              </small>
            </div>
          ))}
        </div>
      )}
      {puede && (
        <div className="ce-seg-nuevo">
          <div className="hint-text" style={{ margin: "0 0 4px" }}>
            ¿Qué pasó?
          </div>
          <div className="ce-seg-tipos">
            {TIPOS_CONTACTO.map((x) => (
              <button key={x.k} type="button" className={tipo === x.k ? "sel" : ""} onClick={() => setTipo(tipo === x.k ? "" : x.k)}>
                {x.t}
              </button>
            ))}
          </div>
          <input className="ce-input" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Comentario (opcional)" onKeyDown={(e) => e.key === "Enter" && guardar()} />
          <label className="hint-text" style={{ display: "block", margin: "8px 0 4px" }}>
            Volver a escribirle el (opcional)
          </label>
          <input className="ce-input" type="date" value={proxima} onChange={(e) => setProxima(e.target.value)} style={{ maxWidth: 200 }} />
          <div>
            <button className="btn btn-primary vj-btn" style={{ marginTop: 10 }} disabled={!tipo && !texto.trim()} onClick={guardar}>
              Guardar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
