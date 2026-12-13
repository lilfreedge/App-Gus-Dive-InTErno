"use client";

import { useEffect, useRef, useState } from "react";
import { CALZADO_EU, textoCalzado, CAMISA, PESO_MIN, PESO_MAX } from "@/lib/tallas";
import { soloDigitos, formatoCedula, rd, fechaCorta, fechaLarga, primerNombre, celValido, formatoCel } from "@/lib/viajes/modelo";
import { menorDe12, edad as edadDe } from "@/lib/estudiantes/modelo";
import FechaNacimiento from "@/components/FechaNacimiento";
import { numeroWhatsApp } from "@/lib/whatsapp-tecnico";
import { CampoCel } from "@/components/viajes/Piezas";
import { IconCheck, IconLock, IconCamera } from "@/components/icons";
import { subirArchivo, avisarDrive } from "@/lib/estudiantes/subir";
import { leerPersona, guardarPersona } from "@/lib/app-gus";
import InstalarApp, { VolverInicio, useAppGusActiva } from "@/components/InstalarApp";
import { fechaCortaItinerario, horaBonita, itinerarioDeCatalogo, nombreParaEstudiante } from "@/lib/estudiantes/itinerario";
import { esOwd, esNitrox } from "@/lib/estudiantes/junto";
import { agruparCursos } from "@/lib/estudiantes/categorias";
import { DECLARACION_RESUMEN, DECLARACION_COMPLETA, DECLARACION_SNSI, ACEPTO_TEXTO, SALUD_LISTA, SALUD_AIRE, SALUD_DENTAL, SALUD_OTRO } from "@/lib/estudiantes/declaracion";

// Control Estudiantes -- el link de registro del estudiante (público, sin
// cuenta). Reemplaza el formulario de Google. Opción D de la maqueta:
// sus datos, su curso, su foto y su cédula, su firma, y cuando vuelve a
// entrar ve cómo va su certificación.

async function api(cuerpo) {
  const r = await fetch("/api/estudiantes/publico", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Algo salió mal. Intenta de nuevo.");
  return j;
}
// V54: subirArchivo vive en lib/estudiantes/subir.js (achica las fotos
// grandes y las sube directo al almacenamiento; antes salía "Failed to fetch").

// V87 (15-nov, con foto de Documentos: "aquí permite que se pueda subir una
// foto desde el celular, no que abra la cámara directo"): la foto para la
// certificación ya no lleva capture="user" (en iPhone abría la cámara de
// frente sin dar a escoger). Ahora el celular pregunta: fototeca, tomar foto
// o escoger archivo. La cédula ya funcionaba así.
function Subir({ id, que, titulo, sub, accept = "image/*", capture, estudianteId, listo, alSubir }) {
  const [estado, setEstado] = useState(listo ? "ok" : null);
  async function elegir(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setEstado("subiendo");
    try {
      await subirArchivo(id, que, f, estudianteId);
      setEstado("ok");
      alSubir && alSubir();
    } catch (err) {
      setEstado({ error: err.message });
    }
  }
  return (
    <label className={`ce-pub-foto${estado === "ok" ? " ok" : ""}`}>
      {estado === "ok" ? <IconCheck size={18} /> : <IconCamera size={18} />}
      <span>
        <b>{estado === "subiendo" ? "Subiendo…" : estado === "ok" ? `${titulo} ✓` : titulo}</b>
        {sub && estado !== "ok" && <small>{sub}</small>}
        {estado?.error && <small className="pb-error">{estado.error}</small>}
      </span>
      <input type="file" accept={accept} capture={capture} hidden onChange={elegir} />
    </label>
  );
}

// V54: la cédula o el pasaporte, en foto, escaneo o PDF (nota 1-nov: "pon que
// acepte formato png jpg, pdf o heic" y "En vez foto, pongamos 'cédula'... O
// algo relacionado con escaneo"). Sin capture, para que pueda escoger la
// cámara o un archivo.
function SubirCedula({ id, tipoDoc, listo, alSubir }) {
  return (
    <Subir
      id={id}
      que="cedula"
      titulo={tipoDoc === "pasaporte" ? "Tu pasaporte" : "Tu cédula"}
      sub="Una foto o un escaneo donde se lea bien."
      accept="image/*,application/pdf,.heic,.heif"
      listo={listo}
      alSubir={alSubir}
    />
  );
}

// Firma con el dedo (o el mouse).
function Firma({ id, estudianteId, alFirmar }) {
  const ref = useRef(null);
  const [hay, setHay] = useState(false);
  const [estado, setEstado] = useState(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c.getContext("2d");
    const escala = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * escala;
    c.height = c.offsetHeight * escala;
    ctx.scale(escala, escala);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1a2733";
    let dibujando = false;
    const pos = (e) => {
      const r = c.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return [t.clientX - r.left, t.clientY - r.top];
    };
    const ini = (e) => {
      e.preventDefault();
      dibujando = true;
      ctx.beginPath();
      ctx.moveTo(...pos(e));
    };
    const mover = (e) => {
      if (!dibujando) return;
      e.preventDefault();
      ctx.lineTo(...pos(e));
      ctx.stroke();
      setHay(true);
    };
    const fin = () => (dibujando = false);
    c.addEventListener("mousedown", ini);
    c.addEventListener("mousemove", mover);
    window.addEventListener("mouseup", fin);
    c.addEventListener("touchstart", ini, { passive: false });
    c.addEventListener("touchmove", mover, { passive: false });
    c.addEventListener("touchend", fin);
    return () => {
      c.removeEventListener("mousedown", ini);
      c.removeEventListener("mousemove", mover);
      window.removeEventListener("mouseup", fin);
      c.removeEventListener("touchstart", ini);
      c.removeEventListener("touchmove", mover);
      c.removeEventListener("touchend", fin);
    };
  }, []);
  function borrar() {
    const c = ref.current;
    c.getContext("2d").clearRect(0, 0, c.width, c.height);
    setHay(false);
  }
  async function guardar() {
    setEstado("subiendo");
    const blob = await new Promise((res) => ref.current.toBlob(res, "image/png"));
    try {
      await subirArchivo(id, "firma", new File([blob], "firma.png", { type: "image/png" }), estudianteId);
      setEstado("ok");
      alFirmar && alFirmar();
    } catch (err) {
      setEstado({ error: err.message });
    }
  }
  if (estado === "ok")
    return (
      <div className="ce-pub-foto ok">
        <IconCheck size={18} />
        <span>
          <b>Firma guardada ✓</b>
        </span>
      </div>
    );
  return (
    <div style={{ marginTop: 8 }}>
      <canvas ref={ref} className="ce-pub-firma" />
      <div style={{ display: "flex", gap: 8 }}>
        <button className="pb-btn sec" onClick={borrar} disabled={!hay || estado === "subiendo"}>
          Borrar
        </button>
        <button className="pb-btn" onClick={guardar} disabled={!hay || estado === "subiendo"}>
          {estado === "subiendo" ? "Guardando…" : "Guardar firma"}
        </button>
      </div>
      {estado?.error && <div className="pb-error">{estado.error}</div>}
    </div>
  );
}

// V119 (maqueta V122, encabezado escogido: "usaremos el azul mar"): el mismo
// encabezado en el link de cursos, el link de interesados y el correo del link
// de curso. Fondo azul mar, GUS al centro y SNSI en la esquina amarilla.
export function CabeceraLinks() {
  return (
    <div className="pb-head ce-cab">
      <span />
      <img src="/logo-gus-icon.png" alt="Gus Dive Center" className="ce-cab-gus" />
      <span className="ce-cab-der">
        <span className="ce-cab-snsi">
          <img src="/logo-snsi.png" alt="SNSI" />
        </span>
      </span>
    </div>
  );
}

export function Privacidad() {
  return (
    <div className="pb-priv">
      <IconLock size={15} />
      <span>Gus Dive Center no comparte esta información con nadie. Solo la usa para el registro de sus estudiantes.</span>
    </div>
  );
}

// V121: "declara" y "salud" (leer y aceptar, maqueta V126 "3") entre el curso y los documentos.
const PROGRESO = ["datos", "curso", "declara", "salud", "firma", "docs"];

// V59: las nacionalidades más comunes de quienes vienen a la tienda.
export const NACIONALIDADES = ["Estados Unidos", "España", "Venezuela", "Haití", "Colombia", "Puerto Rico", "Canadá", "Italia", "Francia", "Alemania", "Argentina", "Cuba", "México", "Reino Unido", "Otra"];

// V65 ("286"): los grupos del link y la información de cada curso.
// V122 (maqueta V130, "7"): las categorías salen del Catálogo (nombre y
// orden que pone la tienda; lib/estudiantes/categorias.js).
function gruposCursos(cursos, categorias) {
  return agruparCursos(cursos, categorias).map((g) => ({ k: g.id, t: g.nombre, lista: g.lista }));
}
// V103 (maqueta V106, "así es que lo quiero", "no en paréntesis"): la etiqueta
// corta del curso junto al nombre, igual que en el app Gus Dive (info.nivel).
const cortaDe = (c) => String(c?.info?.nivel || "").trim();
// V101 (maqueta V105, "76. B"): el Nitrox con el Open Water es un día más de teoría.
// V119 (maqueta V123, "292. texto 3").
const TEXTO_NITROX_JUNTO = "Una clase extra de teoría en un día que acordamos contigo.";
// Open Water → Nitrox; BLS → OXY (Oxygen Provider, otro curso: no es el Nitrox).
// V107 ("oxy no es nitrox, es oxygen provider"): sirve con el curso llamado
// "OXY", "Oxygen Provider" u "Oxygen Provider (OXY)" en el Catálogo.
const PAREJAS = [
  [/^open water diver$/i, /^nitrox$/i],
  [/^bls$/i, /^(oxy|oxygen provider( \(oxy\))?)$/i],
];
function extraDe(cursos, c) {
  const par = PAREJAS.find(([a]) => a.test(String(c.nombre || "").trim()));
  return par ? cursos.find((x) => par[1].test(String(x.nombre || "").trim())) || null : null;
}
// V120 (maqueta V124, "24": "agregar una 'i' en la parte del Nitrox y que cuando le
// den aparezca la info sobre Nitrox, o sea sus beneficios"). Los mismos del app Gus Dive.
const NITROX_BENEFICIOS = [
  ["Más tiempo en el fondo.", "Al respirar menos nitrógeno, puedes quedarte más tiempo a la misma profundidad."],
  ["Menos espera entre buceos.", "El descanso en la superficie puede ser más corto."],
  ["Más buceos en un mismo día.", "Ideal para viajes y fines de semana de buceo."],
  ["Te sirve en todas partes.", "La mayoría de los centros de buceo ofrecen Nitrox."],
];
function InfoNitrox({ cerrar }) {
  return (
    <div className="ce-info-fondo" onClick={cerrar}>
      <div className="ce-info" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ce-info-x" onClick={cerrar} aria-label="Cerrar">
          ×
        </button>
        <b className="ce-info-t">Nitrox</b>
        <div className="pb-h" style={{ margin: "2px 0 4px" }}>
          Es aire enriquecido: lleva más oxígeno y menos nitrógeno que el aire normal.
        </div>
        <ul className="ce-nx-lista">
          {NITROX_BENEFICIOS.map(([t, x]) => (
            <li key={t}>
              <IconCheck size={16} />
              <span>
                <b>{t}</b> {x}
              </span>
            </li>
          ))}
        </ul>
        <button className="pb-btn" onClick={cerrar}>
          Cerrar
        </button>
      </div>
    </div>
  );
}
function BotonInfoNitrox({ abrir }) {
  return (
    <button type="button" className="ce-nx-i" aria-label="Qué es Nitrox" onClick={(e) => (e.preventDefault(), e.stopPropagation(), abrir())}>
      i
    </button>
  );
}
function InfoCurso({ c, cerrar, escoger }) {
  const i = c.info || {};
  const filas = [
    ["Qué es", i.que],
    ["Aprenderás", i.aprenderas],
    ["Duración", i.duracion],
    ["Incluye", i.incluye],
    ["Requisitos", i.requisitos],
  ].filter(([, v]) => v);
  return (
    <div className="ce-info-fondo" onClick={cerrar}>
      <div className="ce-info" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ce-info-x" onClick={cerrar} aria-label="Cerrar">
          ×
        </button>
        <b className="ce-info-t">{c.nombre}</b>
        <div className="pb-h" style={{ margin: "2px 0 6px" }}>
          {[i.nivel, c.precio != null ? rd(c.precio) : ""].filter(Boolean).join(" · ")}
        </div>
        {filas.map(([k, v]) => (
          <div key={k} className="ce-info-f">
            <span>{k}</span>
            <div>{v}</div>
          </div>
        ))}
        <button className="pb-btn" onClick={escoger}>
          Escoger este curso
        </button>
      </div>
    </div>
  );
}

// V55 -- La semana del curso (Open Water: "79"), para cuando escoge la fecha.
// V100 (maqueta V102): si el curso tiene su itinerario confirmado, sale ese
// (con la hora; el examen "lo cuadras con el instructor").
function Semana({ inicio, semana, itinerario, plantilla }) {
  // V106 (maqueta V110): si el curso tiene su itinerario en el Catálogo, sale ese.
  const lista = Array.isArray(itinerario) && itinerario.length ? itinerario : itinerarioDeCatalogo(semana, inicio, plantilla);
  const dias = lista.map((x) => ({ dia: x.cuadrar || !x.fecha ? "Por cuadrar" : fechaCortaItinerario(x.fecha), texto: `${nombreParaEstudiante(x.t)}${x.cuadrar ? " · lo cuadras con el instructor" : x.hora ? ` · ${horaBonita(x.hora)}` : ""}` }));
  if (!dias.length) return null;
  // V106 ("agrega la palabra 'itinerario' encima"): con su título.
  return (
    <>
      <div className="ce-pub-semana-t">Itinerario</div>
      <div className="ce-pub-semana">
        {dias.map((d, i) => (
          <div key={`${d.dia}-${i}`}>
            <span>{d.dia}</span>
            <span>{d.texto}</span>
          </div>
        ))}
      </div>
      {/* V119 (nota del 19-nov, maqueta V123 "293. sí"). */}
      <div className="ce-pub-sujeto">El itinerario está sujeto a cambios.</div>
    </>
  );
}

// V87: el celular del interesado, como lo espera el campo ("809-000-0000" o "+34…").
const celDePre = (x) => {
  const dg = soloDigitos(x?.cel || "");
  return dg ? (dg.length === 10 ? formatoCel(dg) : `+${dg}`) : "";
};

export default function EstudiantePublico({ cursos, categorias = null, tienda, conFechas = false, fijo = "", noAbierto = false, marcaInteresado = "", preInicial = null, mis = false }) {
  // V79 (maqueta V79, "3. A"): si el link trae la marca de un interesado,
  // avisa que lo abrió (queda en su seguimiento).
  useEffect(() => {
    if (!marcaInteresado) return;
    fetch("/api/estudiantes/publico", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "abrio", i: marcaInteresado }) })
      .then((r) => r.json())
      .then((j) => {
        // V84 (notas del 15-nov): sus datos de interesado salen ya puestos
        // en "Tus datos"; solo queda vacío lo que falta.
        // V87: ya vienen puestos con la página (preInicial); esto queda de
        // respaldo, por si la página se abrió sin ellos.
        const x = j?.datos;
        if (!x) return;
        setPre(x);
        const c0 = celDePre(x);
        if (c0) setCel((c) => c || c0);
        setD((v) => ({ ...v, nombre: v.nombre || x.nombre || "", correo: v.correo || x.correo || "" }));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marcaInteresado]);
  const [pre, setPre] = useState(preInicial); // V84: los datos del interesado que abrió su link (V87: llegan con la página)
  const [paso, setPaso] = useState("doc"); // doc | hola | cel | datos | curso | docs | listo | estado
  // V119 (maqueta V123, "290"): con el app Gus Dive apagada no sale "¿Qué
  // quieres hacer?" (ni Mis documentos): va directo a registrarse en un curso.
  const appActiva = useAppGusActiva();
  const [infoNx, setInfoNx] = useState(false); // V120: la "i" de Nitrox
  // V121: leer y aceptar (declaración) y el cuestionario de salud.
  const [pendiente, setPendiente] = useState(null);
  const [acepta, setAcepta] = useState(false);
  const [verDecl, setVerDecl] = useState(false);
  const [salud, setSalud] = useState([]);
  const [saludOtro, setSaludOtro] = useState("");
  const [forma, setForma] = useState(false);
  const [verdad, setVerdad] = useState(false);
  // V122 (maqueta V138): la firma en el registro (dibujada o subida en una imagen).
  const [firmaOk, setFirmaOk] = useState(false);
  const [firmaError, setFirmaError] = useState("");
  const [subiendoFirma, setSubiendoFirma] = useState(false);
  async function subirFirma(ev) {
    const archivo = ev.target.files?.[0];
    ev.target.value = "";
    if (!archivo) return;
    if (!/^image\/(png|jpeg)$/.test(archivo.type)) return setFirmaError("Sube la firma en una imagen PNG o JPG.");
    setFirmaError("");
    setSubiendoFirma(true);
    try {
      await subirArchivo(id, "firma", archivo, res?.estudianteId);
      setFirmaOk(true);
    } catch (e) {
      setFirmaError(e.message);
    }
    setSubiendoFirma(false);
  }
  const [tipoDoc, setTipoDoc] = useState("cedula");
  const [avisoDni, setAvisoDni] = useState(false);
  const [adelanto, setAdelanto] = useState(false); // V61: subió documentos desde la lista de espera
  const [nacionalidad, setNacionalidad] = useState("");
  const [nacOtra, setNacOtra] = useState("");
  const [doc, setDoc] = useState("");
  const [cel, setCel] = useState(() => celDePre(preInicial));
  const [buzo, setBuzo] = useState(null); // lo que devuelve "doc"
  // V76 (pedido explícito: "el sistema debe de reconocerlo y no pedirle
  // nuevamente su info" + maqueta V78 "OK"): si no lo encontramos por su
  // cédula, al escribir su celular se busca si ya estaba anotado como
  // interesado.
  const [interesado, setInteresado] = useState(null);
  const [d, setD] = useState({ nombre: preInicial?.nombre || "", nac: "", correo: preInicial?.correo || "", direccion: "", emergencia: "" });
  const [buceos, setBuceos] = useState("");
  const [cursoId, setCursoId] = useState(cursos[0]?.id || "");
  const [fechaInicio, setFechaInicio] = useState("");
  // V55: el curso escogido en la lista ("71. B": primero el curso, después la fecha).
  const [cursoSel, setCursoSel] = useState("");
  const [fechaVista, setFechaVista] = useState("");
  const [res, setRes] = useState(null); // lo que devuelve "registrar"
  // V65 ("286"): la "i" de un curso y "Agregar Nitrox / OXY" (por curso).
  const [infoDe, setInfoDe] = useState(null);
  const [tambien, setTambien] = useState({});
  // V69 ("83. A"): lo que ya subió en Documentos (para el botón que cambia).
  const [subidos, setSubidos] = useState({});
  // V66 ("313. ok", maqueta V66): el link de un curso con fecha (?curso=) no
  // pide escoger curso. "¿Es otro curso?" lo quita y sale la lista de siempre.
  const [fijoId, setFijoId] = useState(fijo);
  // V62 ("229. si", maqueta V61): "Registrar a un menor de edad". El adulto
  // pone primero sus datos (documento y celular) y después los del menor.
  const [menor, setMenor] = useState(false);
  const [tutorNombre, setTutorNombre] = useState("");
  const [m, setM] = useState({ nombre: "", nac: "", parentesco: "" });
  const edadM = edadDe(m.nac);
  const primerM = primerNombre(m.nombre) || "El menor";
  const [estado, setEstado] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  // Para subir las fotos: con la cédula y el celular; si es un menor, con el
  // permiso que da el servidor al registrarlo.
  const id = res?.menor ? { buzoId: res.buzoId, token: res.token } : { tipoDoc, doc, cel: soloDigitos(cel) };
  const curso = cursos.find((c) => c.id === cursoId);
  const wa = `https://wa.me/${numeroWhatsApp(tienda.whatsapp)}`;
  const ir = (p) => {
    setError("");
    setPaso(p);
    window.scrollTo(0, 0);
  };
  const correr = async (fn) => {
    setError("");
    setCargando(true);
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    }
    setCargando(false);
  };

  const buscar = () =>
    correr(async () => {
      const r = await api({ accion: "doc", tipoDoc, doc });
      setBuzo(r.encontrado ? r : null);
      ir(menor ? "tutor" : r.encontrado ? (appActiva === false ? "cel" : "hola") : "datos");
    });
  // V120 (maqueta V124, "26": "me está dejando registrarme otra vez y no debe de
  // ser"): con el link de un curso, al confirmar el celular se revisa si ya
  // tiene ese curso abierto; si lo tiene, se le dice ahí mismo y no sigue. Se
  // revisa después del celular (no con la cédula sola), para no enseñar si otra
  // persona está registrada.
  const seguirCel = () => {
    if (paso === "cel-estado") return verEstado();
    if (menor || !fijoCurso || !buzo?.tieneCel) return ir("datos");
    return correr(async () => {
      // Si no se puede revisar (p. ej. el celular no coincide), sigue igual que antes.
      const r = await api({ accion: "estado", tipoDoc, doc, cel }).catch(() => null);
      if (!r) return ir("datos");
      const e = (r.estudios || []).find((x) => x.cursoId === fijoCurso.id && !["entregada", "avisado", "cancelado"].includes(x.estado));
      if (!e) return ir("datos");
      setRes({
        ya: true,
        temprano: true,
        primer: r.primer || buzo.primer,
        curso: e.curso,
        fecha: e.fechaInicio || null,
        grupo: e.grupo || "",
        itinerario: (e.dias || []).filter((d) => d.fecha || d.cuadrar).map((d) => ({ fecha: d.fecha, t: d.texto, hora: d.hora, cuadrar: d.cuadrar })),
      });
      ir("listo");
    });
  };
  const verEstado = (p) =>
    correr(async () => {
      const q = p || { tipoDoc, doc, cel };
      const r = await api({ accion: "estado", ...q });
      setEstado(r);
      // V81 (App Gus: "poner su cédula una vez y que quede guardado"): ya
      // confirmó cédula y celular; queda guardado en su celular.
      guardarPersona({ ...q, primer: r.primer });
      ir("estado");
    });
  // V81: si ya entró antes en este celular (App Gus), la cédula y el celular
  // salen puestos; desde App Gus ("Ver mis documentos", ?mis=1) entra solo.
  useEffect(() => {
    const g = leerPersona();
    if (!g) return;
    setTipoDoc(g.tipoDoc);
    setDoc(g.doc);
    setCel(g.cel);
    if (mis) verEstado({ tipoDoc: g.tipoDoc, doc: g.doc, cel: g.cel });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // V101 ("53. sí", maqueta V101): ya no hay lista de espera. Si el curso no
  // tiene fecha o todas están llenas, "Avísame cuando haya fecha" lo anota en
  // Interesados con sus datos (si falta algo, va al link de interesados con el
  // curso ya escogido).
  const [avisado, setAvisado] = useState("");
  const [yaEn, setYaEn] = useState(null);
  const avisarme = (curso) =>
    correr(async () => {
      const nombreCurso = curso.nombre;
      const link = `/me-interesa?curso=${encodeURIComponent(nombreCurso)}`;
      const nombre = menor ? "" : String(d.nombre || buzo?.nombre || "").trim();
      const correo = menor ? "" : String(d.correo || "").trim();
      if (!nombre || !correo || !celValido(cel)) {
        window.location.href = link;
        return;
      }
      const r = await fetch("/api/estudiantes/interesado", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre, cel, correo, curso: nombreCurso, fuente: "Link" }) })
        .then((x) => x.json())
        .catch(() => ({ error: true }));
      if (!r || r.error) {
        window.location.href = link;
        return;
      }
      // V111 (maqueta V112, "161. A"): si ya está inscrito en ese curso, no se anota otra vez.
      setYaEn(r.yaInscrito ? r.yaInscrito : null);
      setAvisado(nombreCurso);
      setCursoSel(curso.id);
      ir("espera");
    });
  // V121 (maqueta V126, "3. ok": "necesito que los estudiantes lean eso"): antes
  // de registrar, la declaración y el cuestionario de salud. "Registrarme"
  // guarda a qué curso iba y pasa a "declara"; al terminar "salud" se registra.
  const registrar = (extra = {}) => {
    setPendiente(extra);
    ir("declara");
  };
  const registrarYa = (extra = {}) =>
    correr(async () => {
      // V59: el contacto de emergencia se guarda como "Nombre · 809-000-0000".
      const emergencia = [String(d.emergenciaNombre || "").trim(), String(d.emergenciaCel || "").trim()].filter(Boolean).join(" · ") || d.emergencia;
      const nac = tipoDoc === "pasaporte" ? (nacionalidad === "Otra" ? nacOtra.trim() : nacionalidad) : "";
      const r = menor
        ? await api({ accion: "registrar", tipoDoc, doc, cel, tutorNombre, menor: m, datos: {}, buceos, cursoId: extra.cursoId || cursoId, fechaInicio, tambien: tambien[extra.cursoId || cursoId] || null, ...extra })
        : await api({ accion: "registrar", tipoDoc, doc, cel, datos: { ...d, emergencia, ...(nac ? { nacionalidad: nac } : {}) }, buceos, cursoId: extra.cursoId || cursoId, fechaInicio, tambien: tambien[extra.cursoId || cursoId] || null, interesadoId: interesado?.interesadoId || (pre ? marcaInteresado : null), ...extra });
      setRes(r);
      // V121: la declaración (y lo que ya tenga) va al Drive.
      if (!r.ya) avisarDrive(r.menor ? { buzoId: r.buzoId, token: r.token } : { tipoDoc, doc, cel });
      if (!menor) guardarPersona({ tipoDoc, doc, cel, primer: primerNombre(d.nombre) || buzo?.primer || "" });
      // V61 ("201"): si queda en lista de espera, va directo a "¡Listo!"; los
      // documentos son opcionales ("¿Quieres adelantar?").
      // V122 (maqueta V137/V138, "1. B"): recién registrado, firma aquí mismo
      // (va en su récord de entrenamiento). Si ya estaba registrado, sigue como antes.
      ir(r.ya ? "docs" : "firma");
    });
  // V76 (maqueta V78 "OK"): mientras escribe su celular en "Tus datos" (solo
  // cuando no lo encontramos por su cédula), se busca si ya estaba anotado
  // como interesado -- si hay uno, se rellena el nombre solo (si todavía
  // estaba en blanco) y se manda su id al registrar, para que quede resuelto.
  useEffect(() => {
    if (buzo || menor || paso !== "datos" || !celValido(cel)) {
      setInteresado(null);
      return;
    }
    let activo = true;
    const t = setTimeout(() => {
      api({ accion: "interesado", tipoDoc, doc, cel })
        .then((r) => {
          if (!activo) return;
          if (r?.encontrado) {
            setInteresado(r);
            setD((x) => (x.nombre.trim() ? x : { ...x, nombre: r.nombre }));
          } else setInteresado(null);
        })
        .catch(() => {});
    }, 450);
    return () => {
      activo = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cel, buzo, menor, paso]);
  const cursoElegido = cursos.find((c) => c.id === cursoSel);
  const fijoCurso = fijoId ? cursos.find((c) => c.fechas.some((f) => f.id === fijoId)) || null : null;
  const fijoFecha = fijoCurso ? fijoCurso.fechas.find((f) => f.id === fijoId) : null;
  const fijoLleno = fijoFecha?.quedan === 0;
  const fijoExtra = fijoCurso ? extraDe(cursos, fijoCurso) : null;

  const falta = buzo?.falta || { nac: true, direccion: true, emergencia: true, correo: true, foto: true, cedula: true };
  const pasoN = PROGRESO.indexOf(paso === "tutor" || paso === "menor" ? "datos" : paso);

  return (
    <div className="pb ce-pub">
      {/* V119 (maqueta V123, "289. ok"): sin "Registro de estudiante". */}
      <CabeceraLinks />
      <div className="pb-body">
        {pasoN >= 0 && (
          <div className="ce-pub-prog">
            {PROGRESO.map((x, i) => (
              <i key={x} className={i <= pasoN ? "ya" : ""} />
            ))}
          </div>
        )}

        {fijoCurso && (paso === "doc" || paso === "hola") && (
          <div className="ce-pub-banda">
            {menor ? "Vas a registrar a un menor en" : "Te vas a registrar en"}
            <b>{fijoCurso.nombre}</b>
            Empieza el {fechaLarga(fijoFecha.inicio)}
          </div>
        )}
        {noAbierto && !fijoCurso && paso === "doc" && <div className="ce-pub-banda gris">Ese curso ya no está abierto. Más adelante escoges tu curso.</div>}

        {paso === "doc" && (
          <div className="pb-card">
            {/* V59 ("163", maqueta-v59 pestaña 6): "¡Bienvenido!", "Cédula" y "Otro
                documento" (pasaporte o documento de otro país, con la nacionalidad). */}
            {menor ? (
              <>
                <div className="pb-t">Registrar a un menor</div>
                <div className="pb-h">Primero pon tu documento (el tuyo, del adulto). Después pones los datos del menor.</div>
              </>
            ) : (
              <>
                <div className="pb-t">¡Bienvenido!</div>
                <div className="pb-h">Pon tu documento para empezar.</div>
              </>
            )}
            <div className="pb-seg">
              <button className={tipoDoc === "cedula" ? "sel" : ""} onClick={() => (setTipoDoc("cedula"), setDoc(""), setAvisoDni(false))}>
                Cédula
              </button>
              <button className={tipoDoc === "pasaporte" ? "sel" : ""} onClick={() => (setTipoDoc("pasaporte"), setDoc(""), setAvisoDni(false))}>
                Otro documento
              </button>
            </div>
            {tipoDoc === "pasaporte" && <label className="ce-pub-l">Pasaporte o documento de tu país</label>}
            <input
              className="pb-input"
              inputMode={tipoDoc === "cedula" ? "numeric" : "text"}
              value={doc}
              onChange={(e) => {
                const v = e.target.value;
                if (tipoDoc === "cedula") {
                  // Si escriben letras o más de 11 números, no es cédula dominicana.
                  setAvisoDni(/[a-z]/i.test(v) || soloDigitos(v).length > 11);
                  setDoc(formatoCedula(v));
                } else setDoc(v.toUpperCase());
              }}
              placeholder={tipoDoc === "cedula" ? "000-0000000-0" : "Ej. AB123456 o 12345678Z"}
              onKeyDown={(e) => e.key === "Enter" && doc && !cargando && buscar()}
            />
            {avisoDni && tipoDoc === "cedula" && (
              <div className="pb-error" style={{ fontWeight: 600 }}>
                ¿No es cédula dominicana?{" "}
                <a style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => (setTipoDoc("pasaporte"), setDoc(""), setAvisoDni(false))}>
                  Toca &quot;Otro documento&quot;
                </a>
              </div>
            )}
            {tipoDoc === "pasaporte" && (
              <>
                <label className="ce-pub-l">Nacionalidad</label>
                <select className="pb-input" value={nacionalidad} onChange={(e) => setNacionalidad(e.target.value)}>
                  <option value="">Escoge…</option>
                  {NACIONALIDADES.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                {nacionalidad === "Otra" && <input className="pb-input" style={{ marginTop: 6 }} value={nacOtra} onChange={(e) => setNacOtra(e.target.value)} placeholder="¿Cuál?" />}
              </>
            )}
            {error && <div className="pb-error">{error}</div>}
            <button className="pb-btn" disabled={cargando || !doc} onClick={buscar}>
              {cargando ? "Buscando…" : "Seguir"}
            </button>
            <Privacidad />
            {menor ? (
              <button className="pb-link" onClick={() => setMenor(false)}>
                ← No, me voy a registrar yo
              </button>
            ) : (
              <div className="ce-pub-menor">
                <b>¿Vas a registrar a un menor de edad?</b>
                {/* V119 (nota 7-dic): sin "Hijo, hija o alguien a tu cargo…". */}
                <div style={{ height: 8 }} />
                <button className="pb-btn sec" onClick={() => (setMenor(true), setError(""), window.scrollTo(0, 0))}>
                  Registrar a un menor de edad
                </button>
              </div>
            )}
          </div>
        )}

        {/* V62 ("229"): los datos del adulto que registra al menor. */}
        {paso === "tutor" && (
          <div className="pb-card">
            {buzo ? (
              <>
                <div className="pb-t">¡Hola, {buzo.primer}!</div>
            {/* V64 ("278. A"): el nombre completo, con el final del celular. */}
            {buzo.nombre && (
              <div className="pb-h" style={{ margin: "0 0 6px" }}>
                {buzo.nombre}
                {buzo.tieneCel ? ` · celular que termina en ${String(buzo.cel).slice(-4)}` : ""}
              </div>
            )}
                <div className="pb-h">{buzo.tieneCel ? `Escribe tu celular, el que termina en ${String(buzo.cel).slice(-4)}.` : "Escribe tu celular. Por ahí te escribimos."}</div>
              </>
            ) : (
              <>
                <div className="pb-t">Tus datos</div>
                <div className="pb-h">Los tuyos, del adulto. Por WhatsApp te escribimos a ti.</div>
                <label className="ce-pub-l">Tu nombre completo</label>
                <input className="pb-input" value={tutorNombre} onChange={(e) => setTutorNombre(e.target.value)} placeholder="Nombre y apellido" />
                <label className="ce-pub-l">Tu celular (WhatsApp)</label>
              </>
            )}
            <CampoCel className="pb-input" value={cel} onChange={setCel} />
            {error && <div className="pb-error">{error}</div>}
            <button className="pb-btn" disabled={!celValido(cel) || (!buzo && !tutorNombre.trim())} onClick={() => ir("menor")}>
              Seguir
            </button>
            <button className="pb-btn sec" onClick={() => ir("doc")}>
              Atrás
            </button>
          </div>
        )}

        {paso === "menor" && (
          <div className="pb-card">
            <div className="ce-pub-registra">
              Lo registra: <b>{buzo ? buzo.corto : tutorNombre.trim()}</b>
              {m.parentesco ? ` (${m.parentesco.toLowerCase()})` : ""} · <span style={{ whiteSpace: "nowrap" }}>{String(soloDigitos(cel)).replace(/^(\d{3})\d{3}(\d{4})$/, "$1-•••-$2")}</span>
            </div>
            <div className="pb-t">Datos del menor</div>
            <label className="ce-pub-l">Nombre completo</label>
            <input className="pb-input" value={m.nombre} onChange={(e) => setM({ ...m, nombre: e.target.value })} placeholder="Nombre y apellido del menor" />
            <label className="ce-pub-l">Fecha de nacimiento</label>
            <FechaNacimiento value={m.nac} onChange={(v) => setM({ ...m, nac: v })} selectClassName="pb-input" />
            {edadM != null && (
              <div className={edadM < 12 || edadM >= 18 ? "pb-error" : "pb-h"} style={{ marginTop: 6 }}>
                {primerM} tiene {edadM} año{edadM === 1 ? "" : "s"}.
                {edadM < 12 ? " El buceo es de 12 años en adelante. Escríbenos por WhatsApp si tienes dudas." : edadM >= 18 ? " Si tiene 18 años o más, que se registre con su propio documento." : ""}
              </div>
            )}
            <label className="ce-pub-l">Parentesco</label>
            <div className="pb-seg">
              {["Mamá", "Papá", "Tutor"].map((x) => (
                <button key={x} className={m.parentesco === x ? "sel" : ""} onClick={() => setM({ ...m, parentesco: x })}>
                  {x}
                </button>
              ))}
            </div>
            <label className="ce-pub-l">¿Cuántos buceos tiene?</label>
            <input className="pb-input" inputMode="numeric" value={buceos} onChange={(e) => setBuceos(e.target.value.replace(/\D/g, ""))} placeholder="0" />
            {error && <div className="pb-error">{error}</div>}
            <button className="pb-btn" disabled={!m.nombre.trim() || edadM == null || edadM < 12 || edadM >= 18 || !m.parentesco} onClick={() => ir("curso")}>
              Seguir
            </button>
            <button className="pb-btn sec" onClick={() => ir("tutor")}>
              Atrás
            </button>
          </div>
        )}

        {paso === "hola" && buzo && (
          <div className="pb-card">
            <div className="pb-t">¡Hola, {buzo.primer}!</div>
            {/* V64 ("278. A"): el nombre completo, con el final del celular. */}
            {buzo.nombre && (
              <div className="pb-h" style={{ margin: "0 0 6px" }}>
                {buzo.nombre}
                {buzo.tieneCel ? ` · celular que termina en ${String(buzo.cel).slice(-4)}` : ""}
              </div>
            )}
            {/* V54: sin "Ya te tenemos registrado de antes" (nota 1-nov). */}
            <div className="pb-h">¿Qué quieres hacer?</div>
            {/* V59 (nota 2-nov): sin "Solo te pedimos lo que nos falta" ni "No soy yo";
                una flecha para volver. */}
            <button className="pb-op" onClick={() => ir("cel")}>
              Registrarme en un curso
            </button>
            {/* V63 ("162", Mi registro): "Mis documentos". */}
            <button className="pb-op" onClick={() => ir("cel-estado")}>
              Mis documentos
              <div className="pb-op-sub">Tus datos, tus cursos con tu pago, tu foto y tu firma.</div>
            </button>
            <button className="pb-link" onClick={() => ir("doc")}>
              ← Volver
            </button>
          </div>
        )}

        {(paso === "cel" || paso === "cel-estado") && (
          <div className="pb-card">
            <div className="pb-t">Tu celular</div>
            {/* V120 (maqueta V124, "23. 4"): sin paréntesis. */}
            <div className="pb-h">{buzo?.tieneCel ? `Escribe tu celular, el que termina en ${String(buzo.cel).slice(-4)}.` : "Escribe tu celular. Por ahí te escribimos."}</div>
            <CampoCel
              className="pb-input"
              value={cel}
              onChange={setCel}
              onKeyDown={(e) => e.key === "Enter" && !cargando && celValido(cel) && seguirCel()}
            />
            {error && <div className="pb-error">{error}</div>}
            <button className="pb-btn" disabled={cargando || !celValido(cel)} onClick={seguirCel}>
              {cargando ? "Un momento…" : "Seguir"}
            </button>
            <button className="pb-btn sec" onClick={() => ir(appActiva === false ? "doc" : "hola")}>
              Atrás
            </button>
          </div>
        )}

        {paso === "datos" && (
          <div className="pb-card">
            <div className="pb-t">Tus datos</div>
            {buzo && <div className="pb-h">Solo lo que nos falta de ti.</div>}
            {!buzo && pre && <div className="ce-pub-aviso" style={{ marginTop: 4 }}>Ya tenemos algunos de tus datos. Revisa que estén bien y completa lo que falta.</div>}
            {!buzo && (
              <>
                {/* V106 (foto de "Tus datos": "intercambia de lugar el nombre y número arriba"): primero el nombre. */}
                <label className="ce-pub-l">Nombre completo</label>
                <input className="pb-input" value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} placeholder="Nombre y apellido" />
                <label className="ce-pub-l">Celular (WhatsApp)</label>
                <CampoCel className="pb-input" value={cel} onChange={setCel} />
                {interesado && !pre && (
                  <div className="ce-pub-aviso" style={{ marginTop: 8 }}>
                    Ya te teníamos anotado como interesado{interesado.curso ? ` en ${interesado.curso}` : ""}
                    {interesado.cuando ? ` (${interesado.cuando})` : ""}. Si ese curso no es el que quieres ahora, lo cambias más abajo.
                  </div>
                )}
              </>
            )}
            {falta.nac && (
              <>
                <label className="ce-pub-l">Fecha de nacimiento</label>
                <FechaNacimiento value={d.nac} onChange={(v) => setD({ ...d, nac: v })} selectClassName="pb-input" />
                {/* V60 (nota 2-nov): el buceo es de 12 años en adelante. */}
                {menorDe12(d.nac) && <div className="pb-error">Para bucear hay que tener 12 años o más. Escríbenos por WhatsApp si tienes dudas.</div>}
              </>
            )}
            {falta.correo && (
              <>
                <label className="ce-pub-l">Correo</label>
                <input className="pb-input" type="email" value={d.correo} onChange={(e) => setD({ ...d, correo: e.target.value })} placeholder="tucorreo@ejemplo.com" />
              </>
            )}
            {falta.direccion && (
              <>
                <label className="ce-pub-l">Dirección</label>
                <input className="pb-input" value={d.direccion} onChange={(e) => setD({ ...d, direccion: e.target.value })} placeholder="Calle, número, sector" />
              </>
            )}
            {falta.emergencia && (
              <>
                {/* V59 (nota 2-nov): "en contacto de emergencia pide nombre y número". */}
                <label className="ce-pub-l">Contacto de emergencia</label>
                <div className="ce-pub-dos">
                  <input className="pb-input" value={d.emergenciaNombre || ""} onChange={(e) => setD({ ...d, emergenciaNombre: e.target.value })} placeholder="Nombre" />
                  <CampoCel className="pb-input" value={d.emergenciaCel || ""} onChange={(v) => setD({ ...d, emergenciaCel: v })} placeholder="Su celular" />
                </div>
              </>
            )}
            <label className="ce-pub-l">¿Cuántos buceos tienes?</label>
            <input className="pb-input" inputMode="numeric" value={buceos} onChange={(e) => setBuceos(e.target.value.replace(/\D/g, ""))} placeholder="0" />
            {error && <div className="pb-error">{error}</div>}
            <button
              className="pb-btn"
              disabled={(!buzo && (!d.nombre.trim() || !celValido(cel))) || (falta.nac && !d.nac) || menorDe12(d.nac)}
              onClick={() => ir("curso")}
            >
              Seguir
            </button>
            <button className="pb-btn sec" onClick={() => ir(buzo ? "cel" : "doc")}>
              Atrás
            </button>
          </div>
        )}

        {paso === "curso" && !conFechas && (
          <div className="pb-card">
            <div className="pb-t">Tu curso</div>
            <label className="ce-pub-l">¿Qué curso vas a tomar?</label>
            <select className="pb-input" value={cursoId} onChange={(e) => setCursoId(e.target.value)}>
              {cursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
            {curso?.precio != null && <div className="pb-h">Precio: {rd(curso.precio)}</div>}
            <label className="ce-pub-l">¿Cuándo empiezas?</label>
            <input className="pb-input" type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
            {error && <div className="pb-error">{error}</div>}
            <button className="pb-btn" disabled={cargando || !cursoId} onClick={() => registrar()}>
              {cargando ? "Registrando…" : "Seguir"}
            </button>
            <button className="pb-btn sec" onClick={() => ir(menor ? "menor" : "datos")}>
              Atrás
            </button>
          </div>
        )}

        {/* V55: primero el curso y después la fecha ("71. B"), con precio ("74"),
            cupos ("72") y la semana de Open Water ("79"). Sin fecha o llena:
            lista de espera ("65"). */}
        {paso === "curso" && conFechas && !fijoCurso && !cursoElegido && (
          <div className="pb-card">
            <div className="pb-t">{menor ? `El curso de ${primerM}` : "Tu curso"}</div>
            <div className="pb-h">{menor ? "¿Qué curso va a tomar?" : "¿Qué curso vas a tomar?"}</div>
            {/* V104 (maqueta V107, "92. B"): primero, grandes, los cursos que
                tienen fecha, con las fechas como botones (se escoge ahí mismo) y
                "Agregar Nitrox"; abajo, en una lista chica, los que todavía no
                tienen fecha, con "Avísame". Antes (V65): una caja por curso,
                por grupos. */}
            {/* V104 (maqueta V107, "92. B" + "me gusta que separaste en la opción A:
                cursos de buceo, primeros auxilios y especialidades... la B con
                eso"): por grupos; en cada grupo, primero, grandes, los cursos
                con fecha (las fechas como botones, se escoge ahí mismo) y
                después, en una lista chica, los que todavía no tienen fecha,
                con "Avísame". */}
            {(() => {
              const avisar = (c) => (setCursoSel(c.id), setCursoId(c.id), setFechaVista(""), ir("espera"));
              return gruposCursos(cursos, categorias).map((g) => (
                <div key={g.k}>
                  {g.t && <div className="ce-op-grupo">{g.t}</div>}
                    {g.lista.filter((c) => c.fechas.length).map((c) => {
                      const extra = extraDe(cursos, c);
                      const todasLlenas = c.fechas.every((f) => f.quedan === 0);
                      const fv = c.fechas.find((f) => f.id === fechaVista);
                      return (
                        <div key={c.id} className="ce-bc">
                          <div className="ce-bc-top">
                            <div>
                              <b className="ce-bc-n">{c.nombre}</b>
                              {cortaDe(c) && " "}
                              {cortaDe(c) && <span className="ag-nivel ce-op-nivel">{cortaDe(c)}</span>}
                              {c.precio != null && <div className="ce-pub-precio">{rd(c.precio)}</div>}
                            </div>
                            {c.info && (
                              <button type="button" className="ce-op-i ce-bc-i" aria-label={`Información de ${c.nombre}`} onClick={() => setInfoDe(c)}>
                                i
                              </button>
                            )}
                          </div>
                          <div className="ce-bc-fechas">
                            {c.fechas.map((f) => {
                              const llena = f.quedan === 0;
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  disabled={llena}
                                  className={`${llena ? "lleno" : ""}${fechaVista === f.id ? " sel" : ""}`}
                                  onClick={() => (setCursoId(c.id), setFechaVista(fechaVista === f.id ? "" : f.id))}
                                >
                                  {fechaCortaItinerario(f.inicio)}
                                  <small>{llena ? "Lleno" : "Disponible"}</small>
                                </button>
                              );
                            })}
                          </div>
                          {extra && (
                            <label className={`ce-op-extra ce-bc-extra${esNitrox(extra.nombre) ? " con-i" : ""}`}>
                              <input type="checkbox" checked={tambien[c.id] === extra.id} onChange={(e) => setTambien({ ...tambien, [c.id]: e.target.checked ? extra.id : null })} />
                              <span>
                                Agregar {extra.nombre}
                                {extra.precio != null ? ` (+${rd(extra.precio)})` : ""}
                                {esOwd(c.nombre) && esNitrox(extra.nombre) && <small className="ce-op-extra-sub">{TEXTO_NITROX_JUNTO}</small>}
                              </span>
                              {esNitrox(extra.nombre) && <BotonInfoNitrox abrir={() => setInfoNx(true)} />}
                            </label>
                          )}
                          {fv && (
                            <div className="ce-bc-sel">
                              <div className="pb-h" style={{ margin: "0 0 4px" }}>
                                Empieza el {fechaLarga(fv.inicio)}
                              </div>
                              <Semana inicio={fv.inicio} semana={c.semana} itinerario={fv.itinerario} plantilla={c.info?.itinerario} />
                              {error && <div className="pb-error">{error}</div>}
                              <button className="pb-btn" disabled={cargando} onClick={() => registrar({ cursoId: c.id, fechaId: fv.id })}>
                                {cargando ? "Registrando…" : "Escoger esta fecha"}
                              </button>
                            </div>
                          )}
                          {todasLlenas && (
                            <button type="button" className="ce-bc-av" onClick={() => avisar(c)}>
                              Todas las fechas están llenas · Avísame cuando haya otra ›
                            </button>
                          )}
                        </div>
                      );
                    })}
                  {g.lista.some((c) => !c.fechas.length) && (
                    <div className="ce-bl">
                        {g.lista.filter((c) => !c.fechas.length).map((c) => (
                          <div key={c.id} className="ce-bl-f">
                            <button type="button" className="ce-bl-main" onClick={() => avisar(c)}>
                              <span className="ce-bl-m">
                                <b>{c.nombre}</b>
                                {cortaDe(c) && " "}
                                {cortaDe(c) && <span className="ag-nivel ce-op-nivel">{cortaDe(c)}</span>}
                                {c.precio != null && <small>{rd(c.precio)}</small>}
                              </span>
                              <span className="ce-bl-av">Avísame ›</span>
                            </button>
                            {c.info && (
                              <button type="button" className="ce-bl-i" aria-label={`Información de ${c.nombre}`} onClick={() => setInfoDe(c)}>
                                i
                              </button>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              ));
            })()}
            {infoDe && <InfoCurso c={infoDe} cerrar={() => setInfoDe(null)} escoger={() => (setInfoDe(null), setCursoSel(infoDe.id), setCursoId(infoDe.id), setFechaVista(""), !infoDe.fechas.length && ir("espera"))} />}
            <button className="pb-btn sec" onClick={() => ir(menor ? "menor" : "datos")}>
              Atrás
            </button>
          </div>
        )}

        {paso === "curso" && conFechas && !fijoCurso && cursoElegido && (
          <div className="pb-card">
            <div className="pb-t">{cursoElegido.nombre}</div>
            <div className="pb-h">
              ¿Cuándo quieres empezar?{cursoElegido.precio != null ? ` Precio: ${rd(cursoElegido.precio)}.` : ""}
            </div>
            {cursoElegido.fechas.map((f) => {
              const llena = f.quedan === 0;
              const abierta = fechaVista === f.id;
              return (
                <div key={f.id}>
                  <button className={`pb-op${abierta ? " sel" : ""}`} onClick={() => setFechaVista(abierta ? "" : f.id)}>
                    Empieza el {fechaLarga(f.inicio)}
                    {llena && <span className="ce-pub-chip lleno">Lleno</span>}
                  </button>
                  {abierta && (
                    <div style={{ margin: "-2px 0 10px" }}>
                      <Semana inicio={f.inicio} semana={cursoElegido.semana} itinerario={f.itinerario} plantilla={cursoElegido.info?.itinerario} />
                      {error && <div className="pb-error">{error}</div>}
                      {llena ? (
                        <div className="ce-pub-aviso" style={{ textAlign: "center" }}>Esta fecha ya se llenó.</div>
                      ) : (
                        <button className="pb-btn" disabled={cargando} onClick={() => registrar({ cursoId: cursoElegido.id, fechaId: f.id })}>
                          {cargando ? "Registrando…" : "Escoger esta fecha"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {cursoElegido.fechas.length > 0 && cursoElegido.fechas.every((f) => f.quedan === 0) && (
              <>
                <div className="ce-pub-aviso" style={{ textAlign: "center", marginTop: 6 }}>Todas las fechas de {cursoElegido.nombre} están llenas.</div>
                <button className="pb-btn" disabled={cargando} onClick={() => avisarme(cursoElegido)}>
                  {cargando ? "Un momento…" : "Avísame cuando haya otra fecha"}
                </button>
              </>
            )}
            <button className="pb-btn sec" onClick={() => (setCursoSel(""), setFechaVista(""))}>
              Escoger otro curso
            </button>
          </div>
        )}

        {paso === "curso" && conFechas && fijoCurso && (
          <div className="pb-card">
            {/* V106 ("quita 'tu curso'"): para un menor sigue diciendo de quién es. */}
            {menor && <div className="pb-h" style={{ margin: 0 }}>{`El curso de ${primerM}`}</div>}
            <div className="pb-t">
              {fijoCurso.nombre}
              {cortaDe(fijoCurso) && " "}
              {cortaDe(fijoCurso) && <span className="ag-nivel ce-op-nivel">{cortaDe(fijoCurso)}</span>}
            </div>
            <div className="pb-h" style={{ marginTop: 0 }}>
              Empieza el {fechaLarga(fijoFecha.inicio)}
              {/* V106 ("quita 'quedan 6 cupos', que no salgan los cupos"): solo "Lleno". */}
              {fijoLleno && <> <span className="ce-pub-chip lleno">Lleno</span></>}
            </div>
            {fijoLleno ? (
              <div className="pb-h">Esta fecha ya se llenó.</div>
            ) : (
              <>
                {fijoCurso.precio != null && <div className="ce-pub-precio">{rd(fijoCurso.precio)}</div>}
                <div style={{ textAlign: "left" }}>
                  <Semana inicio={fijoFecha.inicio} semana={fijoCurso.semana} itinerario={fijoFecha.itinerario} plantilla={fijoCurso.info?.itinerario} />
                </div>
                {fijoExtra && (
                  <label className={`ce-op-extra ce-fijo-extra${esNitrox(fijoExtra.nombre) ? " con-i" : ""}`}>
                    <input type="checkbox" checked={tambien[fijoCurso.id] === fijoExtra.id} onChange={(e) => setTambien({ ...tambien, [fijoCurso.id]: e.target.checked ? fijoExtra.id : null })} />
                    <span>
                      Agregar {fijoExtra.nombre}
                      {fijoExtra.precio != null ? ` (+${rd(fijoExtra.precio)})` : ""}
                      {esOwd(fijoCurso.nombre) && esNitrox(fijoExtra.nombre) && <small className="ce-op-extra-sub">{TEXTO_NITROX_JUNTO}</small>}
                    </span>
                    {esNitrox(fijoExtra.nombre) && <BotonInfoNitrox abrir={() => setInfoNx(true)} />}
                  </label>
                )}
              </>
            )}
            {error && <div className="pb-error">{error}</div>}
            {fijoLleno ? (
              !fijoCurso.fechas.some((x) => x.id !== fijoFecha.id && x.quedan !== 0) && (
                <button className="pb-btn" disabled={cargando} onClick={() => avisarme(fijoCurso)}>
                  {cargando ? "Un momento…" : "Avísame cuando haya otra fecha"}
                </button>
              )
            ) : (
              <button className="pb-btn" disabled={cargando} onClick={() => registrar({ cursoId: fijoCurso.id, fechaId: fijoFecha.id })}>
                {/* V119 (maqueta V123, "291. sí"). */}
                {cargando ? "Registrando…" : "Registrarme"}
              </button>
            )}
            {/* V119 (maqueta V123, "291. sí"): sin "¿Es otro curso? Ver todos los cursos";
                cada quien recibe el link de su curso. Si está lleno, sigue "Ver otras fechas". */}
            {fijoLleno && fijoCurso.fechas.some((x) => x.id !== fijoFecha.id && x.quedan !== 0) && (
              <button className="pb-btn sec" onClick={() => (setFijoId(""), setCursoSel(fijoCurso.id), setCursoId(fijoCurso.id), setFechaVista(""))}>
                Ver otras fechas de {fijoCurso.nombre}
              </button>
            )}
            <button className="pb-btn sec" onClick={() => ir(menor ? "menor" : "datos")}>
              Atrás
            </button>
          </div>
        )}

        {paso === "espera" && cursoElegido && (
          <div className="pb-card">
            {/* V59 (maqueta-v57 pestaña 2, "114"; nota 2-nov: "que el estudiante
                decida qué quiere hacer"): un título claro, una frase, y él decide. */}
            <div className="ce-pub-espera">
              <div className="ce-pub-espera-ic">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <rect x="3" y="4.5" width="18" height="16" rx="2" />
                  <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
                </svg>
              </div>
              <div className="pb-t">{avisado === cursoElegido.nombre ? (yaEn ? (yaEn.terminado ? "Ya hiciste este curso" : "Ya tienes tu cupo") : "Te avisamos") : cursoElegido.fechas.length ? "Las fechas están llenas" : "Todavía no hay fecha"}</div>
              <div className="pb-h">
                para <b>{cursoElegido.nombre}</b>
              </div>
            </div>
            {avisado === cursoElegido.nombre && yaEn ? (
              <div className="ce-pub-aviso" style={{ textAlign: "center" }}>
                {yaEn.terminado ? (
                  <>
                    Ya hiciste <b>{cursoElegido.nombre}</b> con nosotros.
                  </>
                ) : (
                  <>
                    <b>Ya tienes tu cupo.</b> Ya estás inscrito en {cursoElegido.nombre}
                    {yaEn.inicio ? `, que empieza el ${fechaLarga(yaEn.inicio)}` : ""}. No hace falta que te anotes otra vez.
                  </>
                )}
              </div>
            ) : avisado === cursoElegido.nombre ? (
              <div className="ce-pub-aviso" style={{ textAlign: "center" }}>
                <b>¡Listo!</b> Te avisamos por correo y WhatsApp cuando abramos una fecha de {cursoElegido.nombre}.
              </div>
            ) : (
              <>
                <div className="ce-pub-aviso" style={{ textAlign: "center" }}>
                  Te avisamos por correo y WhatsApp cuando abramos una fecha.
                </div>
                {error && <div className="pb-error">{error}</div>}
                <button className="pb-btn" disabled={cargando} onClick={() => avisarme(cursoElegido)}>
                  {cargando ? "Un momento…" : "Avísame cuando haya fecha"}
                </button>
              </>
            )}
            <button className="pb-btn sec" onClick={() => (setFijoId(""), setCursoSel(""), ir("curso"))}>
              Ver otro curso
            </button>
            {avisado === cursoElegido.nombre && <VolverInicio />}
          </div>
        )}

        {paso === "docs" && res && (
          <div className="pb-card">
            <div className="pb-t">Documentos</div>
            {res.menor ? (
              <>
                {/* V62 ("229"): las fotos son del menor y firma el adulto. */}
                {/* V68 ("16"): sin "Con esto no tienen que traer copias a la tienda"; el texto nuevo de la foto. */}
                <Subir id={id} que="foto" titulo={`La foto de ${res.primer} para la certificación`} sub="Sale en su carnet de buzo. De frente, con buena luz, idealmente con fondo blanco y sin lentes de sol." alSubir={() => setSubidos((x) => ({ ...x, foto: true }))} />
                <Subir id={id} que="cedula" titulo="Su acta de nacimiento o su pasaporte" sub="Una foto o un escaneo donde se lea bien." accept="image/*,application/pdf,.heic,.heif" alSubir={() => setSubidos((x) => ({ ...x, cedula: true }))} />
              </>
            ) : (
              <>
                {/* V68 ("16"): sin "Con esto no tienes que traer copias a la tienda"; el texto nuevo de la foto. */}
                <div className="pb-h">Si ahora no puedes, lo haces después entrando otra vez con tu cédula.</div>
                <Subir id={id} que="foto" titulo="Tu foto para la certificación" sub="Sale en tu carnet de buzo. De frente, con buena luz, idealmente con fondo blanco y sin lentes de sol." listo={buzo && !falta.foto} alSubir={() => setSubidos((x) => ({ ...x, foto: true }))} />
                <SubirCedula id={id} tipoDoc={tipoDoc} listo={buzo && !falta.cedula} alSubir={() => setSubidos((x) => ({ ...x, cedula: true }))} />
              </>
            )}
            {/* V64 ("288"): en el registro ya no se pide la firma del récord de
                entrenamiento (todavía no ha visto nada). Se integra después con
                el récord, como diga Pipe. */}
            {/* V69 ("83. A"): un solo botón que cambia: "Lo hago después"
                mientras falte algo y "Terminar" cuando ya subió las dos. */}
            {(() => {
              const fotoOk = subidos.foto ?? (!res.menor && !!buzo && !falta.foto);
              const cedOk = subidos.cedula ?? (!res.menor && !!buzo && !falta.cedula);
              const n = (fotoOk ? 1 : 0) + (cedOk ? 1 : 0);
              return (
                <>
                  <button className="pb-btn" onClick={() => ir("listo")}>
                    {n === 2 ? "Terminar" : "Lo hago después"}
                  </button>
                  {n === 1 && <div className="pb-h" style={{ textAlign: "center", margin: "6px 0 0" }}>Te falta una; la puedes subir después.</div>}
                </>
              );
            })()}
          </div>
        )}

        {/* V121 (maqueta V126, "3"): paso 1, la declaración. */}
        {paso === "declara" && (
          <div className="pb-card">
            <div className="pb-t">Antes de seguir</div>
            <div className="pb-h">Lee y acepta la declaración del curso.</div>
            <div className="ce-decl-resumen">
              <b>Lo importante:</b>
              {/* V123 (maqueta V150, "8"): numerada, en el mismo orden que la completa. */}
              <ol>
                {DECLARACION_RESUMEN.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
              <button type="button" className="pb-link" style={{ margin: "4px 0 0" }} onClick={() => setVerDecl(true)}>
                Leer la declaración completa ›
              </button>
            </div>
            <label className="ce-decl-ck">
              <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
              <span>{menor ? `Leí y acepto la declaración en nombre de ${primerNombre(m.nombre) || "mi representado"}.` : ACEPTO_TEXTO}</span>
            </label>
            <button className="pb-btn" disabled={!acepta} onClick={() => ir("salud")}>
              Seguir
            </button>
            <button className="pb-btn sec" onClick={() => ir("curso")}>
              Atrás
            </button>
          </div>
        )}
        {/* V123 (maqueta V150, "8. 1"): la completa con el mismo orden y número que
            "Lo importante", y abajo "Ver la declaración de SNSI": el texto de su
            formulario tal cual (imágenes), con "‹ Volver". */}
        {verDecl && (
          <div className="ce-info-fondo" onClick={() => setVerDecl(false)}>
            {/* key: al cambiar de una a otra, empieza arriba. */}
            <div key={String(verDecl)} className="ce-info" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="ce-info-x" onClick={() => setVerDecl(false)} aria-label="Cerrar">
                ×
              </button>
              {verDecl === "snsi" ? (
                <>
                  <button type="button" className="ce-decl-volver" onClick={() => setVerDecl(true)}>
                    ‹ Volver
                  </button>
                  <b className="ce-info-t">Declaración de SNSI</b>
                  {DECLARACION_SNSI.map((src) => (
                    <img key={src} className="ce-decl-img" src={src} alt="Declaración de SNSI" />
                  ))}
                </>
              ) : (
                <>
                  <b className="ce-info-t">Declaración del curso</b>
                  {DECLARACION_COMPLETA.map(([t, x], i) => (
                    <div key={t} className="ce-decl-sec">
                      <b>
                        {i + 1}. {t}
                      </b>
                      <p>{x}</p>
                    </div>
                  ))}
                  <button type="button" className="ce-decl-snsi" onClick={() => setVerDecl("snsi")}>
                    Ver la declaración de SNSI
                  </button>
                </>
              )}
              <button className="pb-btn" onClick={() => setVerDecl(false)}>
                Cerrar
              </button>
            </div>
          </div>
        )}
        {/* V121 (maqueta V126, "3": "Marca lo que te aplique"): paso 2, la salud. */}
        {paso === "salud" && (
          <div className="pb-card">
            <div className="pb-t">Tu salud</div>
            <div className="pb-h">{menor ? `Marca lo que le aplique a ${primerNombre(m.nombre) || "tu representado"}.` : "Marca lo que te aplique."}</div>
            <div className="ce-salud">
              {[...SALUD_LISTA, SALUD_DENTAL].map((t) => (
                <label key={t} className="ce-salud-ck">
                  <input type="checkbox" checked={salud.includes(t)} onChange={(e) => setSalud((x) => (e.target.checked ? [...x, t] : x.filter((y) => y !== t)))} />
                  <span>{t}</span>
                </label>
              ))}
              <div className="ce-salud-t">Importante para respirar aire comprimido</div>
              {[...SALUD_AIRE, SALUD_OTRO].map((t) => (
                <label key={t} className="ce-salud-ck">
                  <input type="checkbox" checked={salud.includes(t)} onChange={(e) => setSalud((x) => (e.target.checked ? [...x, t] : x.filter((y) => y !== t)))} />
                  <span>{t === SALUD_OTRO ? "Otro problema médico (escribe cuál)" : t}</span>
                </label>
              ))}
              {salud.includes(SALUD_OTRO) && <input className="pb-input" style={{ marginTop: 6 }} value={saludOtro} maxLength={200} onChange={(e) => setSaludOtro(e.target.value)} placeholder="¿Cuál?" />}
            </div>
            {/* "Estoy en buena forma física" va aparte (él: "ahora mismo parece parte de lo demás"). */}
            <label className="ce-decl-ck ce-salud-forma">
              <input type="checkbox" checked={forma} onChange={(e) => setForma(e.target.checked)} />
              <span>{menor ? "Está en buena forma física para bucear." : "Estoy en buena forma física para bucear."}</span>
            </label>
            <label className="ce-decl-ck">
              <input type="checkbox" checked={verdad} onChange={(e) => setVerdad(e.target.checked)} />
              <span>Declaro que lo que marqué es verdad.</span>
            </label>
            <div className={salud.length > 0 ? "ce-salud-aviso" : "ce-salud-nota"}>Si marcas alguno, te vamos a pedir un certificado médico antes de entrar al agua.</div>
            {error && <div className="pb-error">{error}</div>}
            <button
              className="pb-btn"
              disabled={cargando || !verdad || (salud.includes(SALUD_OTRO) && !saludOtro.trim())}
              onClick={() => registrarYa({ ...(pendiente || {}), declaracion: { acepta, verdad, forma, salud, otro: saludOtro, porTutor: !!menor } })}
            >
              {cargando ? "Un momento…" : "Seguir"}
            </button>
            <button className="pb-btn sec" onClick={() => ir("declara")}>
              Atrás
            </button>
          </div>
        )}

        {/* V122 (maqueta V137/V138): la firma, después de la salud. Se guarda en su
            curso y sale sola en su récord de entrenamiento, en cada clase. */}
        {paso === "firma" && res && (
          <div className="pb-card">
            <div className="pb-t">{res.menor || menor ? "Firma del padre, madre o tutor" : "Tu firma"}</div>
            <div className="pb-h">Firma con el dedo. Con tu firma aceptas la declaración y confirmas lo que marcaste en tu salud. Va en tu récord de entrenamiento.</div>
            {firmaOk ? (
              <div className="ce-pub-foto ok">
                <IconCheck size={18} />
                <span>
                  <b>Firma guardada ✓</b>
                </span>
              </div>
            ) : (
              <>
                <Firma id={id} estudianteId={res.estudianteId} alFirmar={() => setFirmaOk(true)} />
                <div className="ce-firma-subir">
                  <b>¿Ya tienes tu firma en una imagen?</b>
                  <label className="pb-btn sec" style={{ display: "block", textAlign: "center", cursor: "pointer" }}>
                    {subiendoFirma ? "Subiendo…" : "Subir mi firma (PNG o JPG)"}
                    <input type="file" accept="image/png,image/jpeg" hidden disabled={subiendoFirma} onChange={subirFirma} />
                  </label>
                  <small>Mejor con fondo blanco o transparente.</small>
                </div>
              </>
            )}
            {firmaError && <div className="pb-error">{firmaError}</div>}
            <button className="pb-btn" disabled={!firmaOk} onClick={() => ir(res.espera ? "listo" : "docs")}>
              Seguir
            </button>
          </div>
        )}

        {paso === "listo" && res && (
          <div className={`pb-card${res.espera && !res.ya ? " ce-fin-espera" : ""}`} style={{ textAlign: "center" }}>
            <div className={`pb-ok${res.temprano ? " ce-ya-ok" : ""}`}>
              <IconCheck size={res.espera && !res.ya ? 40 : 34} />
            </div>
            <div className="pb-t">{res.menor ? `¡Listo! ${res.primer} quedó ${res.espera && !res.ya ? "anotado" : "registrado"}.` : res.temprano ? `¡Hola, ${res.primer}!` : `¡Listo, ${res.primer}!`}</div>
            {/* V66 ("303. B", maqueta V65): la de lista de espera es sencilla y
                grande: el visto, "¡Listo, Juanito!" y una frase. */}
            {/* V54: sin lo del pago ni lo de la certificación (nota 1-nov: "porque
                le esta pidiendo eso si el estudiante ni sabe aún el curso... No
                hace sentido, el buzo ni siquiera ha empezado el curso"). */}
            {/* V119 (maqueta V123, "294. texto 2"): "Te registraste en <curso>, que
                empieza el <fecha>." con el curso y la fecha resaltados, y si el
                curso tiene grupo de WhatsApp, que entre al grupo. */}
            <div className="pb-h">
              {res.espera && !res.ya ? (
                res.llena ? (
                  <>Esa fecha se llenó. Te avisamos por WhatsApp si se abre un cupo o cuando haya otra fecha para <b>{res.curso}</b>.</>
                ) : (
                  <>Te avisamos por WhatsApp cuando haya fecha para <b>{res.curso}</b>.</>
                )
              ) : (
                <>
                  {res.menor ? (res.ya ? `Ya teníamos a ${res.primer} en ` : `Registraste a ${res.primer} en `) : res.temprano ? "Ya estás registrado en " : res.ya ? "Ya te teníamos en " : "Te registraste en "}
                  <b>{res.curso}</b>
                  {res.fecha ? (
                    <>
                      , que empieza el <b>{fechaLarga(res.fecha)}</b>
                    </>
                  ) : null}
                  {"."}
                  {/* V120 (maqueta V124, "25"): sin "Te escribiremos por WhatsApp para coordinar."
                      "26": si ya estaba registrado, se le dice al confirmar el celular. */}
                  {res.temprano ? " No hace falta que te registres otra vez." : ""}
                  {res.grupo ? " Entra a nuestro grupo de WhatsApp para estar al tanto de todo." : ""}
                </>
              )}
            </div>
            {/* V119 (maqueta V123, "294": "quita el botón de escribir por WhatsApp"): solo
                el botón del grupo del curso (si tiene), justo debajo del mensaje. */}
            {!(res.espera && !res.ya) && res.grupo && (
              <a className="pb-btn ce-pub-wa" href={res.grupo} target="_blank" rel="noopener noreferrer" style={{ display: "block", textDecoration: "none", marginTop: 10 }}>
                Entrar al grupo de WhatsApp del curso
              </a>
            )}
            {res.tambien && res.tambienJunto && (
              <div className="pb-h" style={{ marginTop: 4 }}>
                {/* V101 (maqueta V105): el Nitrox con el Open Water ya va en esa misma semana. */}
                {/* V107 (maqueta V111, "A"): el otro curso (p. ej. Oxygen Provider con BLS)
                    ya no se menciona aquí; sigue quedando anotado. */}
                <>
                  {/* V120 (maqueta V124, "25"): con el mismo texto de la pantalla del curso. */}
                  También quedaste en <b>{res.tambien}</b>: una clase extra de teoría en un día que acordamos contigo.
                </>
              </div>
            )}
            {res.fecha && (res.semana || res.itinerario?.length > 0) && (
              <div style={{ textAlign: "left" }}>
                <Semana inicio={res.fecha} semana={res.semana} itinerario={res.itinerario} />
              </div>
            )}
            {res.espera && !res.ya ? (
              <>
                {/* V66 ("312. A", maqueta V66): el botón grande es para algo que puede
                    hacer ya (adelantar sus documentos, opcional); WhatsApp, chiquito
                    abajo, por si tiene una pregunta. */}
                {!adelanto && (
                  <>
                    <button className="pb-btn ce-fin-btn" onClick={() => (setAdelanto(true), ir("docs"))}>
                      Adelantar mis documentos
                    </button>
                    <div className="ce-fin-mini">
                      Opcional: {res.menor ? `la foto de ${res.primer} y su documento` : tipoDoc === "cedula" ? "tu foto y tu cédula" : "tu foto y tu documento"}, para que cuando haya fecha ya esté listo.
                    </div>
                  </>
                )}
                <a className="ce-fin-wa" href={wa} target="_blank" rel="noopener noreferrer">
                  ¿Tienes alguna pregunta? Escríbenos
                </a>
              </>
            ) : null}
          </div>
        )}

        {infoNx && <InfoNitrox cerrar={() => setInfoNx(false)} />}
        {paso === "estado" && estado && <MisDocumentos estado={estado} setEstado={setEstado} id={id} tipoDoc={tipoDoc} doc={doc} cel={cel} setCel={setCel} tienda={tienda} wa={wa} ir={ir} />}
        {/* V81 (maqueta V81/V82): la tarjeta para instalar App Gus. */}
        {((paso === "listo" && res) || (paso === "estado" && estado)) && <VolverInicio />}
        {((paso === "listo" && res) || (paso === "estado" && estado)) && <InstalarApp style={{ marginTop: 12 }} />}
      </div>
    </div>
  );
}

// V63 ("162", Mi registro): cuando el estudiante vuelve a entrar con su
// cédula y su celular, ve "Mis documentos": sus datos (y los puede cambiar),
// sus cursos con cómo va y el pago adentro (con un aviso de lo que debe), su
// foto y su firma (se cambian cada 6 meses) y, si registró a un menor, cómo va.
const fechaDMA = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
function MisDocumentos({ estado, setEstado, id, tipoDoc, doc, cel, setCel, tienda, wa, ir }) {
  // V64 ("279"): cambiar su celular, una vez al mes.
  const [cambiaCel, setCambiaCel] = useState(false);
  const [nuevoCel, setNuevoCel] = useState({ a: "", b: "" });
  const [msjCel, setMsjCel] = useState("");
  async function guardarCel() {
    setMsjCel("");
    try {
      const r = await api({ accion: "cel-cambiar", tipoDoc, doc, cel, nuevo: nuevoCel.a, otraVez: nuevoCel.b });
      setCel(soloDigitos(nuevoCel.a));
      const desde = new Date(Date.now() + 30 * 86400000 - 4 * 3600000).toISOString().slice(0, 10);
      setEstado({ ...estado, datos: { ...estado.datos, cel: r.cel }, celCambio: { puede: false, desde } });
      setCambiaCel(false);
      setNuevoCel({ a: "", b: "" });
      setMsjCel("Listo, ya tenemos tu celular nuevo.");
    } catch (e) {
      setMsjCel(e.message);
    }
  }
  // V93 (maqueta v93, aprobada): tallas y peso, editables en cualquier momento.
  const tallasIni = estado.datos?.tallas || {};
  const [d, setD] = useState({
    correo: estado.datos?.correo || "",
    direccion: estado.datos?.direccion || "",
    emergencia: estado.datos?.emergencia || "",
    calzado: tallasIni.calzado ? String(tallasIni.calzado) : "",
    camisa: tallasIni.camisa || "",
    peso: tallasIni.peso_lbs ? String(tallasIni.peso_lbs) : "",
  });
  const [guardando, setGuardando] = useState(false);
  const [msj, setMsj] = useState("");
  const [firmando, setFirmando] = useState(null);
  const cambio = estado.datos && (d.correo !== (estado.datos.correo || "") || d.direccion !== (estado.datos.direccion || "") || d.emergencia !== (estado.datos.emergencia || "") || d.calzado !== (tallasIni.calzado ? String(tallasIni.calzado) : "") || d.camisa !== (tallasIni.camisa || "") || d.peso !== (tallasIni.peso_lbs ? String(tallasIni.peso_lbs) : ""));
  async function guardar() {
    setGuardando(true);
    setMsj("");
    try {
      const tallas = { calzado: d.calzado, camisa: d.camisa, peso_lbs: d.peso };
      await api({ accion: "datos", tipoDoc, doc, cel, datos: { correo: d.correo, direccion: d.direccion, emergencia: d.emergencia, tallas } });
      setEstado({ ...estado, datos: { ...estado.datos, correo: d.correo, direccion: d.direccion, emergencia: d.emergencia, tallas } });
      setMsj("Guardado.");
    } catch (e) {
      setMsj(e.message);
    }
    setGuardando(false);
  }
  const ORDEN = ["curso", "almacen", "certificacion", "entregada"];
  return (
    <div className="pb-card">
      <div className="pb-t">Mis documentos</div>
      <div className="pb-h">Hola, {estado.primer}.</div>

      {estado.datos && (
        <div className="ce-mis">
          <div className="ce-mis-t">Mis datos</div>
          <div className="ce-mis-fijo">
            <span>{estado.datos.nombre}</span>
            <span>
              Celular que termina en {String(estado.datos.cel || "").slice(-4)}
              {estado.celCambio?.puede !== false ? (
                !cambiaCel && (
                  <>
                    {" · "}
                    <a className="pb-perfil-link" onClick={() => (setCambiaCel(true), setMsjCel(""))}>
                      Cambiar mi celular
                    </a>
                  </>
                )
              ) : (
                <> · lo puedes cambiar desde el {fechaDMA(estado.celCambio.desde)}</>
              )}
            </span>
            {estado.datos.nac && <span>Nació el {fechaDMA(estado.datos.nac)}</span>}
          </div>
          {cambiaCel && (
            <div className="pb-perfil-caja">
              <b>Cambiar mi celular</b>
              <div className="pb-h" style={{ margin: "2px 0 6px" }}>
                Se puede cambiar una vez al mes. Por ese número te escribimos por WhatsApp y con él entras aquí.
              </div>
              <label className="ce-pub-l">Celular nuevo (WhatsApp)</label>
              <CampoCel className="pb-input" value={nuevoCel.a} onChange={(x) => setNuevoCel({ ...nuevoCel, a: x })} />
              <label className="ce-pub-l">Escríbelo otra vez</label>
              <CampoCel className="pb-input" value={nuevoCel.b} onChange={(x) => setNuevoCel({ ...nuevoCel, b: x })} />
              <button className="pb-btn" disabled={!celValido(nuevoCel.a) || !celValido(nuevoCel.b)} onClick={guardarCel}>
                Guardar mi celular nuevo
              </button>
              <button className="pb-btn sec pb-chico" onClick={() => (setCambiaCel(false), setMsjCel(""))}>
                Cancelar
              </button>
            </div>
          )}
          {msjCel && <div className={/^Listo/.test(msjCel) ? "pb-h" : "pb-error"}>{msjCel}</div>}
          <label className="ce-pub-l">Correo</label>
          <input className="pb-input" type="email" value={d.correo} onChange={(e) => setD({ ...d, correo: e.target.value })} placeholder="tucorreo@ejemplo.com" />
          <label className="ce-pub-l">Dirección</label>
          <input className="pb-input" value={d.direccion} onChange={(e) => setD({ ...d, direccion: e.target.value })} placeholder="Calle, número, sector" />
          <label className="ce-pub-l">Contacto de emergencia</label>
          <input className="pb-input" value={d.emergencia} onChange={(e) => setD({ ...d, emergencia: e.target.value })} placeholder="Nombre · celular" />
          <div className="ce-mis-t" style={{ marginTop: 14 }}>
            Mis tallas y peso
          </div>
          <div className="pb-h" style={{ fontSize: 12.5 }}>
            Necesitamos esta info para reservarte tu equipo
          </div>
          <label className="ce-pub-l">Talla de calzado</label>
          <select className="pb-input" value={d.calzado} onChange={(e) => setD({ ...d, calzado: e.target.value })}>
            <option value="">Escoge</option>
            {CALZADO_EU.map((eu) => (
              <option key={eu} value={eu}>
                {textoCalzado(eu)}
              </option>
            ))}
          </select>
          <label className="ce-pub-l">Talla de camisa</label>
          <select className="pb-input" value={d.camisa} onChange={(e) => setD({ ...d, camisa: e.target.value })}>
            <option value="">Escoge</option>
            {CAMISA.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label className="ce-pub-l">Peso (lbs)</label>
          <input className="pb-input" type="number" inputMode="numeric" min={PESO_MIN} max={PESO_MAX} value={d.peso} onChange={(e) => setD({ ...d, peso: e.target.value })} placeholder="Ej. 165" />
          {cambio && (
            <button className="pb-btn" disabled={guardando} onClick={guardar}>
              {guardando ? "Guardando…" : "Guardar mis datos"}
            </button>
          )}
          {msj && <div className={msj === "Guardado." ? "pb-h" : "pb-error"}>{msj}</div>}
          <div className="pb-h" style={{ fontSize: 12.5 }}>
            Para cambiar tu nombre o tu documento, escríbenos por WhatsApp.
          </div>
        </div>
      )}

      <div className="ce-mis-t" style={{ marginTop: 14 }}>
        Mis cursos
      </div>
      {!estado.estudios.length && <div className="pb-h">Todavía no tienes un curso registrado.</div>}
      {estado.estudios.map((e) => (
        <div key={e.id} className="ce-pub-curso">
          <b>{e.curso}</b>
          <div className="pb-h" style={{ margin: "2px 0 6px" }}>
            {[e.escuela, e.fechaInicio ? `${e.fechaInicio > new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10) ? "empieza" : "empezó"} el ${fechaCorta(e.fechaInicio)}` : ""].filter(Boolean).join(" · ")}
          </div>
          {/* V119 (maqueta V123, "294"): el grupo de WhatsApp de su curso. */}
          {e.grupo && ["curso", "espera"].includes(e.estado) && (
            <a className="pb-btn ce-pub-wa" href={e.grupo} target="_blank" rel="noopener noreferrer" style={{ display: "block", textDecoration: "none", margin: "4px 0 8px" }}>
              Entrar al grupo de WhatsApp del curso
            </a>
          )}
          {e.estado === "espera" && <div className="ce-pub-aviso" style={{ marginBottom: 6 }}>Todavía no tiene fecha. Te escribimos por WhatsApp cuando haya fecha.</div>}
          {e.estado !== "espera" &&
            [
              { k: "curso", t: "En curso", sub: "Terminando las clases, el pago y el examen." },
              { k: "almacen", t: "Estamos procesando tu certificación", sub: `La mandamos a ${e.escuela || "la escuela"}.` },
              { k: "certificacion", t: "Tu certificación está lista", sub: "Te vamos a avisar por WhatsApp." },
              { k: "entregada", t: "¡Listo, ya estás certificado!", sub: `${e.escuela || "La escuela"} te mandó un correo con tus datos para entrar a su app. ¡Felicidades!` },
            ].map((x) => {
              const actual = ORDEN.indexOf(e.estado === "avisado" ? "entregada" : e.estado);
              const yo = ORDEN.indexOf(x.k);
              return (
                <div key={x.k} className="ce-pub-et">
                  <i className={yo < actual ? "ok" : yo === actual ? "ya" : ""} />
                  <div>
                    <b>{x.t}</b>
                    {yo === actual && <div className="pb-h" style={{ margin: 0 }}>{x.sub}</div>}
                  </div>
                </div>
              );
            })}
          {e.estado === "curso" && e.avance && (
            <div className="ce-mis-avance">
              <div>
                Llevas {e.avance.hechos} de {e.avance.total}
                {e.falta?.length ? ` · te falta: ${e.falta.join(", ")}` : ""}
              </div>
              <span className="ce-barra">
                <i style={{ width: `${e.avance.pct}%` }} />
              </span>
            </div>
          )}
          {e.precio != null && (
            <div className={`ce-pub-pago${e.debe > 0 ? " debe" : ""}`}>
              <b>{e.debe > 0 ? `Te falta pagar ${rd(e.debe)}` : "Tu pago está completo"}</b>
              <div>
                Curso {rd(e.precio)} · pagado {rd(e.pagado)}
              </div>
            </div>
          )}
          {e.debe !== 0 && <Pago tienda={tienda} id={id} estudianteId={e.id} soloSubir={e.precio == null} />}
          {e.firma && e.estado !== "espera" && (
            <div className="ce-mis-firma">
              {e.firma.hay && !e.firma.puede ? (
                <div className="ce-pub-foto ok">
                  <IconCheck size={18} />
                  <span>
                    <b>Firma guardada ✓</b>
                    <small>Se puede cambiar desde el {fechaDMA(e.firma.desde)}.</small>
                  </span>
                </div>
              ) : firmando === e.id || !e.firma.hay ? (
                <>
                  <label className="ce-pub-l">Firma para tu récord de entrenamiento</label>
                  <Firma id={id} estudianteId={e.id} alFirmar={() => setFirmando(null)} />
                </>
              ) : (
                <button className="pb-btn sec pb-chico" onClick={() => setFirmando(e.id)}>
                  Cambiar mi firma
                </button>
              )}
            </div>
          )}
        </div>
      ))}

      <div className="ce-mis-t" style={{ marginTop: 14 }}>
        Mi foto y mi documento
      </div>
      {estado.foto?.hay && !estado.foto.puede ? (
        <div className="ce-pub-foto ok">
          <IconCheck size={18} />
          <span>
            <b>Tu foto ✓</b>
            <small>Se puede cambiar desde el {fechaDMA(estado.foto.desde)}.</small>
          </span>
        </div>
      ) : (
        <Subir id={id} que="foto" titulo={estado.foto?.hay ? "Cambiar mi foto para la certificación" : "Tu foto para la certificación"} sub="Sale en tu carnet de buzo. De frente, con buena luz, idealmente con fondo blanco y sin lentes de sol." listo={false} />
      )}
      <SubirCedula id={id} tipoDoc={tipoDoc} listo={!estado.falta?.cedula} />
      <div className="pb-h" style={{ fontSize: 12.5 }}>
        La foto y la firma se pueden cambiar cada 6 meses.
      </div>

      {estado.menores?.length > 0 && (
        <>
          <div className="ce-mis-t" style={{ marginTop: 14 }}>
            Los que registraste
          </div>
          {estado.menores.map((m, i) => (
            <div key={i} className="ce-pub-curso">
              <b>{m.primer}</b>
              {m.estudios.map((e) => (
                <div key={e.id} className="pb-h" style={{ margin: "2px 0 0" }}>
                  {e.curso} — {e.estado === "espera" ? "sin fecha todavía" : e.etapa.toLowerCase()}
                  {e.debe > 0 ? ` · falta pagar ${rd(e.debe)}` : ""}
                </div>
              ))}
              {!m.estudios.length && <div className="pb-h">Sin curso.</div>}
            </div>
          ))}
        </>
      )}

      <a className="pb-btn ce-pub-wa" href={wa} target="_blank" rel="noopener noreferrer">
        Escribir por WhatsApp
      </a>
      <button className="pb-link" onClick={() => ir("doc")}>
        Volver al inicio
      </button>
    </div>
  );
}

function Pago({ tienda, precio, id, estudianteId, soloSubir }) {
  const [copiado, setCopiado] = useState("");
  const copiar = (n) => {
    try {
      navigator.clipboard.writeText(n);
    } catch {}
    setCopiado(n);
    setTimeout(() => setCopiado(""), 1800);
  };
  const subir = <Subir id={id} que="comprobante" titulo="Subir comprobante de pago" sub="Foto o PDF de la transferencia." accept="image/*,application/pdf,.heic,.heif" estudianteId={estudianteId} />;
  if (soloSubir || !tienda.cuentas?.length) return subir;
  return (
    <div className="pb-comp">
      {/* V54: las cuentas de los cursos no son las de los buceos (nota 1-nov:
          "Aqui los datos bancarios cambian"; "70.": Gus Dive SRL, pesos y
          dólares, con el RNC). Están en CUENTAS_CURSOS (lib/estudiantes/modelo.js). */}
      <b>Para pagar{precio != null ? ` (${rd(precio)})` : ""}</b>
      <div className="pb-h" style={{ margin: "2px 0 6px" }}>
        Transferencia a nombre de {tienda.titular}
        {tienda.rnc ? ` (RNC ${tienda.rnc})` : ""}. Puedes pagar por partes.
      </div>
      <div className="pb-cuentas">
        {tienda.cuentas.map((c) => (
          <div key={c.numero} className="pb-cuenta">
            <div>
              <div className="pb-cuenta-t">
                {c.banco} · {c.tipo}
              </div>
              <div className="pb-cuenta-n">{c.numero}</div>
            </div>
            <button className="pb-copiar" onClick={() => copiar(c.numero)}>
              {copiado === c.numero ? "Copiado" : "Copiar"}
            </button>
          </div>
        ))}
      </div>
      {subir}
    </div>
  );
}
