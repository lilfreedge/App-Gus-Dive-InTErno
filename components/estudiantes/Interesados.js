"use client";

import { useState } from "react";
import { Buscar, CampoCel, IconoWA, Modal } from "@/components/viajes/Piezas";
import { IconPlus, IconEdit } from "@/components/icons";
import { FUENTES, linkWhatsApp, hoyISO, fechaCorta, fechaDeIso, soloDigitos, fechaCursoCorta, fechasDe, quedan } from "@/lib/estudiantes/modelo";
import FechaNacimiento from "@/components/FechaNacimiento";
import { formatoCel } from "@/lib/viajes/modelo";
import { nuevoId } from "@/lib/estudiantes/datos";
import CompartirLink, { urlCompleta } from "@/components/CompartirLink";
import { cursoDe } from "./Inicio";
import OpcionesCursos from "./OpcionesCursos";

// Interesados (1-nov-2026: "Me interesa poder tener un listado de
// interesados también"): los que preguntan por un curso y todavía no se
// inscriben. "Inscribir" los pasa a Estudiantes.
const VACIO = { nombre: "", cel: "", correo: "", curso: "", cuando: "", fuente: "Instagram", nota: "", recordar: "", seguimiento: [] };
const correoMalo = (c) => !!String(c || "").trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c).trim());

// V62 ("245. ok", maqueta V62): un seguimiento como el de los Holds y el de
// las fichas. Cada interesado tiene su historia (qué le dijiste, qué te dijo y
// cuándo volver a escribirle). El estado se pone solo según lo último que se
// anota.
export const TIPOS_SEG_INT = [
  { k: "escribi", t: "Le escribí", estado: "escribimos" },
  { k: "no_contesta", t: "No contesta", estado: "escribimos" },
  // V76 (pedido explícito, con foto: botón "Enviar Link de curso a
  // estudiante" -- se anota solo cuando se usa ese botón).
  { k: "link_curso", t: "Le envié el link para inscribirse", estado: "va" },
  { k: "va", t: "Va a inscribirse", estado: "va" },
  { k: "otra_fecha", t: "Quiere otra fecha", estado: "escribimos" },
  { k: "no", t: "No le interesa", estado: "no" },
];
const tipoSeg = (k) => TIPOS_SEG_INT.find((x) => x.k === k) || { k, t: k === "nota" ? "Nota" : k === "inscrito" ? "Se inscribió" : k === "abrio_link" ? "Abrió el link de inscripción" : "Anotó" };
// V79 (maqueta V79, "3. A"): ¿abrió el último link de inscripción que se le mandó?
export function abrioLink(x) {
  const seg = x.seguimiento || [];
  const mandado = seg.filter((h) => h.tipo === "link_curso").map((h) => String(h.en || "")).sort().pop() || "";
  return seg.some((h) => h.tipo === "abrio_link" && String(h.en || "") >= mandado);
}
// El link de inscripción para un interesado: con la fecha (si hay) y su marca.
export const linkCursoPara = (x, fechaId) => urlCompleta(`/estudiante?${fechaId ? `curso=${encodeURIComponent(fechaId)}&` : ""}i=${encodeURIComponent(x.id)}`);
const cuandoFue = (iso) => {
  if (!iso) return "";
  // La hora guardada es UTC; aquí se pasa a la hora de RD (UTC-4).
  const t = new Date(iso).getTime();
  const d = isNaN(t) ? String(iso).slice(0, 10) : new Date(t - 4 * 3600 * 1000).toISOString().slice(0, 10);
  const h = hoyISO();
  const ayer = new Date(new Date(h + "T12:00:00").getTime() - 86400000).toISOString().slice(0, 10);
  return d === h ? "hoy" : d === ayer ? "ayer" : fechaCorta(d);
};
// La historia completa, la más nueva arriba. La primera línea (cómo llegó) y
// la nota vieja (de antes del seguimiento) salen aunque no estén guardadas.
export function historiaInteresado(x) {
  const lista = [...(x.seguimiento || [])].sort((a, b) => String(b.en || "").localeCompare(String(a.en || "")));
  const base = [];
  if (x.nota) base.push({ id: "nota", tipo: "nota", texto: x.nota, en: x.creadoEn, fija: true });
  base.push({ id: "llego", tipo: "llego", t: x.via === "link" ? "Se anotó por el link" : "Lo agregaron a mano", en: x.creadoEn, fija: true });
  const arriba = x.estado === "inscrito" && !lista.some((h) => h.tipo === "inscrito") ? [{ id: "inscrito", tipo: "inscrito", t: "Se inscribió", fija: true }] : [];
  return [...arriba, ...lista, ...base];
}
const ultimo = (x) => [...(x.seguimiento || [])].sort((a, b) => String(b.en || "").localeCompare(String(a.en || "")))[0] || null;

const sumarDiasIso = (iso, n) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
};
const sinProx = (t) => String(t || "").replace(/\s*·?\s*próximo seguimiento: [^·]*/i, "").trim();

export function Interesados({ db, p, yo, ops, ir, avisar, abrirId = null }) {
  // V76 (maqueta V74 aprobada: "recuerda que vamos a reemplazar esta
  // parte... aprobé maqueta y todo") -- se quita el filtro por estado
  // (Nuevos/Le escribimos/etc.) y se filtra por curso en su lugar. Sin
  // ningún curso tocado se ven todos los interesados, de cualquier
  // estado; lo que pasó con cada uno se sigue viendo en su tarjeta.
  const [filtroCurso, setFiltroCurso] = useState(null);
  const [q, setQ] = useState("");
  const [nuevo, setNuevo] = useState(null);
  const [abierto, setAbierto] = useState(() => (abrirId ? db.interesados.find((x) => x.id === abrirId) || null : null));
  const t = q.trim().toLowerCase();
  const td = soloDigitos(q);
  const hoy = hoyISO();
  // Quien ya se inscribió (estado "inscrito") ya está en Estudiantes y sale de esta lista.
  const enLista = db.interesados.filter((x) => x.estado !== "inscrito");
  const cursosConInteresados = [...new Set(enLista.map((x) => x.curso).filter(Boolean))].map((c) => ({ c, n: enLista.filter((x) => x.curso === c).length }));
  const lista = enLista
    .filter((x) => (t ? (x.nombre || "").toLowerCase().includes(t) || (td.length >= 4 && soloDigitos(x.cel).includes(td)) : filtroCurso ? x.curso === filtroCurso : true))
    .sort((a, b) => (a.recordar && a.recordar <= hoy ? -1 : 0) - (b.recordar && b.recordar <= hoy ? -1 : 0));
  const cursos = db.cursos.filter((c) => c.activo).map((c) => c.nombre);

  function guardarNuevo() {
    if (!nuevo.nombre.trim()) return avisar("Falta el nombre.");
    if (correoMalo(nuevo.correo)) return avisar("Revisa el correo.");
    const x = { ...nuevo, id: nuevoId(), nombre: nuevo.nombre.trim(), cel: soloDigitos(nuevo.cel), correo: String(nuevo.correo || "").trim(), estado: "nuevo", via: "mano", creadoEn: new Date().toISOString() };
    ops.guardarInteresado(x, true, `Agregó un interesado: ${x.nombre}${x.curso ? ` (${x.curso})` : ""}`);
    setNuevo(null);
    setFiltroCurso(null);
    setQ("");
  }

  return (
    <>
      {/* V76 (pedido explícito, con foto: "pon los botones en interesados
          asi como estan en cursos") -- título y botones en la misma fila,
          como en "Cursos abiertos". */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Interesados
        </h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {/* V124 (maqueta V156, "11. ok"): con el permiso "Agregar y editar". */}
          {p.int_editar && (
            <button className="btn btn-primary vj-btn" onClick={() => setNuevo({ ...VACIO, curso: cursos[0] || "" })}>
              <IconPlus size={16} /> Agregar interesado
            </button>
          )}
          {/* V62 ("249"): "Lo mismo para Me interesa". V74 (pedido
              explícito, con foto: cambiar el nombre del botón y el mensaje
              de WhatsApp). */}
          <CompartirLink ruta="/me-interesa" etiqueta="Compartir link de interesados" mensaje="Hola, aquí te dejo el link para que te anotes como interesado en nuestros cursos:" tituloQr="Registro de interesado" avisar={avisar} />
        </div>
      </div>
      {nuevo && (
        <div className="ce-etapa">
          <h4>Nuevo interesado</h4>
          {/* V80 (notas del 13-nov, con foto: "Quitar Escribirle de nuevo
              el"): al agregar ya no se pone la fecha; se pone en el
              seguimiento ("Próximo seguimiento"). */}
          <FormInteresado f={nuevo} setF={setNuevo} cursos={cursos} categorias={db.categorias} cursosObj={db.cursos.filter((c) => c.activo)} sinRecordar />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary vj-btn" onClick={guardarNuevo}>
              Guardar
            </button>
            <button className="btn secondary vj-btn" onClick={() => setNuevo(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      <div className="vj-filtros">
        {cursosConInteresados.map(({ c, n }) => (
          <button key={c} className={`vj-filtro ce-filtro${filtroCurso === c && !t ? " sel" : ""}`} onClick={() => (setFiltroCurso(filtroCurso === c ? null : c), setQ(""))}>
            {c} <span>{n}</span>
          </button>
        ))}
      </div>
      <Buscar value={q} onChange={setQ} placeholder="Buscar por nombre o celular…" />
      {lista.map((x) => {
        const u = ultimo(x);
        return (
          <div key={x.id} className="ce-est" role="button" tabIndex={0} onClick={() => setAbierto(x)}>
            <div className="ce-est-t">
              <b>{x.nombre}</b>
              {x.curso && <span className="ce-chip curso">{x.curso}</span>}
              {abrioLink(x) && <span className="ce-chip azul">Abrió el link</span>}
              {/* V78 (pedido explícito: "por que debe de decir algo? en
                  que me aporta eso?" → "1. si", quitarlo): ya no sale el
                  chip de "Ya es buzo de Gus" / "Ya lo teníamos registrado".
                  El dato (buzoId) se sigue guardando y usando al inscribir. */}
            </div>
            {/* V62 ("245"): en la lista se ve lo último que pasó. V74
                (pedido explícito, con foto: "Esto es un interesado, Quita
                esto: Nuevo, nadie le ha escrito · por el link · 12 nov") --
                para un interesado nuevo (sin seguimiento todavía) ya no se
                muestra esta línea. Si ya tiene seguimiento, se sigue viendo
                lo último que pasó, igual que antes. */}
            {u && (
              <div className="ce-est-m ce-int-ult">
                {/* V85: sin la fecha del próximo seguimiento (ya sale abajo en "Escribirle de nuevo"); en las entradas viejas venía dentro del comentario. */}
                {[`Último: "${tipoSeg(u.tipo).t}"`, u.quien, cuandoFue(u.en)].filter(Boolean).join(" · ") + (sinProx(u.texto) ? ` · ${sinProx(u.texto)}` : "")}
              </div>
            )}
            {x.recordar && !["inscrito", "no"].includes(x.estado) && (
              <div className={`ce-est-m${x.recordar <= hoy ? " ce-recordar" : ""}`}>{x.recordar <= hoy ? "Escribirle de nuevo hoy" : `Escribirle de nuevo el ${fechaCursoCorta(x.recordar)}`}</div>
            )}
            {/* V75 (pedido explícito: "el boton de whatsapp e inscribir no
                parecen botones. arregla, e intercambialos de lugar") --
                Inscribir va primero ahora; los dos se ven más como botones
                de verdad (más grandes, con relleno) en vez de chips. */}
            {!["inscrito", "no"].includes(x.estado) && (
              // V83 (pedido explícito: "el click no funciona bien dentro de
              // cada botón de interesados... hay que darle como cerca del
              // nombre"): esta fila ocupaba todo el ancho de la tarjeta y
              // frenaba el toque, así que tocar a la derecha de los botones
              // no abría la ficha. Ahora solo los dos botones lo frenan.
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                {p.int_inscribir && p.registrar && (
                  <button className="btn vj-btn ce-int-insc" onClick={(e) => (e.stopPropagation(), ir(`nuevo:${x.id}`))}>
                    Inscribir
                  </button>
                )}
                {x.cel && (
                  <button
                    className="btn vj-btn ce-wa"
                    onClick={(e) => {
                      e.stopPropagation();
                      window.open(linkWhatsApp(x.cel, `Hola ${x.nombre.split(" ")[0]}, te escribimos de Gus Dive Center por el curso${x.curso ? ` de ${x.curso}` : ""}.`), "_blank", "noopener");
                      if (x.estado === "nuevo")
                        ops.guardarInteresado(
                          { ...x, estado: "escribimos", seguimiento: [...(x.seguimiento || []), { id: nuevoId(), tipo: "escribi", texto: "Por WhatsApp", quien: yo?.corto || "", en: new Date().toISOString() }] },
                          false,
                          `Le escribió a un interesado: ${x.nombre}`
                        );
                    }}
                  >
                    <IconoWA on /> WhatsApp
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {!lista.length && <div className="card hint-text">{t ? "No hay nadie con esa búsqueda." : "No hay nadie aquí."}</div>}
      {abierto && <DetalleInteresado x={db.interesados.find((y) => y.id === abierto.id) || abierto} db={db} p={p} yo={yo} ops={ops} ir={ir} cursos={cursos} avisar={avisar} cerrar={() => setAbierto(null)} />}
    </>
  );
}

function FormInteresado({ f, setF, cursos, categorias, cursosObj, sinRecordar }) {
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="ce-form">
      <div className="ce-form-fila">
        <label>
          Nombre
          <input value={f.nombre} onChange={(e) => set("nombre", e.target.value)} autoFocus />
        </label>
        <label>
          Celular
          <CampoCel value={f.cel ? formatoCel(f.cel) : ""} onChange={(v) => set("cel", v)} />
        </label>
      </div>
      <div className="ce-form-fila">
        <label>
          Curso que le interesa
          <select value={f.curso} onChange={(e) => set("curso", e.target.value)}>
            <option value="">No sabe todavía</option>
            {/* V122 (maqueta V130, "6"): con el título de cada categoría. */}
            {cursosObj ? <OpcionesCursos cursos={cursosObj} categorias={categorias} porNombre /> : cursos.map((c) => <option key={c}>{c}</option>)}
            {f.curso && !cursos.includes(f.curso) && <option value={f.curso}>{f.curso}</option>}
          </select>
        </label>
        <label>
          ¿Cómo se enteró?
          <select value={f.fuente} onChange={(e) => set("fuente", e.target.value)}>
            {/* V105: lo que escribió en "Otro" por el link (o "Link") se queda como está. */}
            {f.fuente && !FUENTES.includes(f.fuente) && <option value={f.fuente}>{f.fuente}</option>}
            {FUENTES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      {/* V74 (pedido explícito, con foto: "borrar seccion de 'cuando
          quieres empezar'") -- se quita el campo; "Escribirle de nuevo el"
          se queda, ahora solo. */}
      {!sinRecordar && (
        <label>
          Escribirle de nuevo el
          <input type="date" value={f.recordar || ""} onChange={(e) => set("recordar", e.target.value)} />
        </label>
      )}
      {/* V78: el correo también se puede poner o corregir aquí (ahí le
          llega el link del curso). */}
      <label>
        Correo
        <input type="email" value={f.correo || ""} onChange={(e) => set("correo", e.target.value)} placeholder="correo@ejemplo.com" />
      </label>
      <label>
        Nota
        <input value={f.nota} onChange={(e) => set("nota", e.target.value)} />
      </label>
    </div>
  );
}

// V62 ("245"): al tocar a alguien se abre su ficha con el seguimiento, en vez
// del formulario. Los datos se cambian con "Editar datos".
function DetalleInteresado({ x, db, p, yo, ops, ir, cursos, cerrar, avisar }) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState(x);
  const [tipo, setTipo] = useState("");
  const [texto, setTexto] = useState("");
  const [prox, setProx] = useState(""); // V80: fecha del próximo seguimiento
  const [otraFecha, setOtraFecha] = useState(false); // V85: "Otra fecha…" abre el calendario
  // V57 -- "dame ese poder absoluto": el Titular puede borrar un interesado.
  const [borrando, setBorrando] = useState(false);
  const [eligiendo, setEligiendo] = useState(null); // V80: "inscribir" | "link"
  const est = x.estudianteId ? db.estudiantes.find((e) => e.id === x.estudianteId) : null;
  const historia = historiaInteresado(x);
  const cerradoYa = x.estado === "inscrito";

  function anotar() {
    // V76 (pedido explícito, con foto: "quita la fecha") -- ya no se pone
    // la fecha para recordar desde aquí (eso se quitó); si quiere
    // recordatorio lo pone en "Editar datos". Si marca "No le interesa"
    // se sigue quitando el recordatorio que tuviera puesto.
    if (!tipo && !texto.trim() && !prox) return avisar("Escoge qué pasó o escribe algo.");
    const entrada = { id: nuevoId(), tipo: tipo || "nota", texto: texto.trim(), quien: yo?.corto || "", en: new Date().toISOString() };
    const nuevoEstado = tipo ? tipoSeg(tipo).estado : x.estado === "nuevo" ? "escribimos" : x.estado;
    // V80 (notas del 13-nov, con foto: "Ponme las fechas de próximo
    // seguimiento otra vez aquí"): si se pone, queda como la fecha para
    // escribirle de nuevo (sale en la lista y en "Escribirle de nuevo hoy").
    const y = { ...x, seguimiento: [...(x.seguimiento || []), entrada], estado: cerradoYa ? x.estado : nuevoEstado, recordar: tipo === "no" ? "" : prox || x.recordar };
    // V85 (maqueta V85: "en cualquier opción se quita la repetición"): la
    // fecha va aparte en la entrada (prox), no dentro del comentario; así
    // en la lista no sale dos veces (en "Último" y en "Escribirle de nuevo").
    if (prox && tipo !== "no") entrada.prox = prox;
    ops.guardarInteresado(y, false, `Seguimiento de un interesado: ${x.nombre} (${tipoSeg(entrada.tipo).t}${entrada.texto ? `: ${entrada.texto}` : ""}${entrada.prox ? ` · próximo seguimiento: ${fechaCursoCorta(entrada.prox)}` : ""})`);
    setTipo("");
    setTexto("");
    setProx("");
    setOtraFecha(false);
  }

  // V80 (maqueta V81, pregunta 3: "ok") -- al tocar "Inscribir" o "Enviar
  // link de curso" primero se escoge el curso abierto (ElegirCurso, abajo):
  // de ahí se inscribe en esa fecha, o se le manda el link de esa fecha por
  // WhatsApp o por correo. Reemplaza los dos botones de la V77/V78 ("Enviar
  // link de curso a estudiante" y "Enviar link de curso por correo"). El
  // link lleva la fecha y la marca del interesado ("Abrió el link", V79);
  // al inscribirse con el mismo celular sale solo de Interesados (V78).
  async function mandarLink(fecha, por) {
    const cuando = `lunes ${fechaCorta(fecha.inicio)}`;
    const nombreCurso = db.cursos.find((c) => c.id === fecha.cursoId)?.nombre || x.curso || "el curso";
    if (por === "whatsapp") {
      window.open(linkWhatsApp(x.cel, `Hola ${x.nombre.split(" ")[0]}, aquí tienes el link para inscribirte en ${nombreCurso}, que empieza el ${cuando}: ${linkCursoPara(x, fecha.id)}`), "_blank", "noopener");
    } else {
      const r = await fetch("/api/estudiantes/interesado/correo-curso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id, fechaId: fecha.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo enviar el correo.");
      avisar(`Correo enviado a ${x.correo}`);
    }
    ops.guardarInteresado(
      { ...x, estado: cerradoYa ? x.estado : "va", seguimiento: [...(x.seguimiento || []), { id: nuevoId(), tipo: "link_curso", texto: `${nombreCurso} · ${cuando} · por ${por === "whatsapp" ? "WhatsApp" : "correo"}`, quien: yo?.corto || "", en: new Date().toISOString(), fechaId: fecha.id }] },
      false,
      `Le envió el link de curso a un interesado: ${x.nombre} (${nombreCurso} · ${cuando})`
    );
    setEligiendo(null);
  }

  return (
    <Modal titulo={x.nombre} sub={[x.curso || "Sin curso todavía", x.via === "link" ? "por el link" : "a mano", fechaDeIso(x.creadoEn), x.cel ? formatoCel(x.cel) : "", x.correo || ""].filter(Boolean).join(" · ")} cerrar={cerrar}>
      {/* V76 (pedido explícito: "Boton de editar datos ponlo abajo a la
          derecha o arriba a la derecha y que sea mas discreto", "poner
          boton de inscribir mas chevere, puede tener el amarillo del
          app") -- Editar datos pasa a un link chiquito arriba a la
          derecha; Inscribir y WhatsApp quedan como los dos botones
          principales, del mismo tamaño, Inscribir con el amarillo del
          app. */}
      {p.int_editar && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button className="ce-int-editar-top" onClick={() => (setF(x), setEditando((e) => !e))}>
            <IconEdit size={13} /> {editando ? "Cerrar datos" : "Editar datos"}
          </button>
        </div>
      )}
      {/* V76 (pedido explícito, con foto: "el boton de whatsapp vamos a
          ponerlo mas pequeno. Sube un poco el boton de inscribir") --
          Inscribir queda más grande y WhatsApp más chico. */}
      {/* V84 (notas del 15-nov, con foto: "aquí quiero que pongas el link de
          enviar link de curso más atractivo, así como está el de
          'inscribir', y ponlo encima" y "cambiar inscribir por 'inscribir
          desde la tienda'"). */}
      {p.int_link && !cerradoYa && (x.cel || x.correo) && (
        <button className="btn vj-btn ce-int-insc ce-int-link-grande" onClick={() => setEligiendo(eligiendo === "link" ? null : "link")}>
          Enviar link de curso
        </button>
      )}
      <div className="ce-int-acc">
        {p.int_inscribir && p.registrar && !cerradoYa && (
          <button className="btn vj-btn ce-int-insc" onClick={() => setEligiendo(eligiendo === "inscribir" ? null : "inscribir")}>
            Inscribir desde la tienda
          </button>
        )}
        {x.cel && (
          <a className="btn vj-btn ce-wa ce-int-wa-chico" href={linkWhatsApp(x.cel, `Hola ${x.nombre.split(" ")[0]}, te escribimos de Gus Dive Center por el curso${x.curso ? ` de ${x.curso}` : ""}.`)} target="_blank" rel="noopener noreferrer">
            <IconoWA on /> WhatsApp
          </a>
        )}
      </div>
      {eligiendo && (
        <ElegirCurso
          db={db}
          x={x}
          modo={eligiendo}
          ir={ir}
          cerrar={() => setEligiendo(null)}
          alInscribir={(fecha) => (cerrar(), ir(`nuevo:${x.id}:${fecha.id}`))}
          alMandar={mandarLink}
          avisar={avisar}
        />
      )}
      {est && (
        <a className="vj-link" onClick={() => (cerrar(), ir(`estudiante:${est.id}`))}>
          Ver su ficha de estudiante ({est.curso}) ›
        </a>
      )}

      {editando && (
        <div className="ce-etapa" style={{ marginTop: 10 }}>
          <FormInteresado f={f} setF={setF} cursos={cursos} categorias={db.categorias} cursosObj={db.cursos.filter((c) => c.activo)} sinRecordar />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button
              className="btn btn-primary vj-btn"
              onClick={() => {
                if (!f.nombre.trim()) return avisar("Falta el nombre.");
                if (correoMalo(f.correo)) return avisar("Revisa el correo.");
                ops.guardarInteresado({ ...x, nombre: f.nombre.trim(), cel: soloDigitos(f.cel), correo: String(f.correo || "").trim(), curso: f.curso, fuente: f.fuente, cuando: f.cuando, nota: f.nota }, false, `Cambió los datos de un interesado: ${x.nombre}`);
                setEditando(false);
              }}
            >
              Guardar datos
            </button>
            <button className="btn secondary vj-btn" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="section-title" style={{ marginTop: 14 }}>
        Seguimiento
      </div>
      <div className="ce-int-hist">
        {historia.map((h) => (
          <div key={h.id} className={`ce-int-h${h.fija ? " fija" : ""}`}>
            <b>{h.t || tipoSeg(h.tipo).t}</b>
            <span>
              {[h.quien, cuandoFue(h.en)].filter(Boolean).join(" · ")}
              {h.texto ? ` · "${h.texto}"` : ""}
              {h.prox ? ` · próximo seguimiento: ${fechaCursoCorta(h.prox)}` : ""}
            </span>
          </div>
        ))}
      </div>

      {/* V76 (pedido explícito: "vamos a restructurar la forma de
          seguimiento... se ve muy reguero", luego "Sobre maqueta 76,
          propuesta D", y luego, con foto, "quita la fecha") -- "¿qué
          pasó?" es un solo selector, el comentario y Guardar quedan en
          la misma fila. La fecha para recordar se quitó de aquí (se
          sigue pudiendo poner desde "Editar datos"). */}
      {p.int_editar && !cerradoYa && (
        <div className="ce-int-nuevo">
          <div className="ce-int-fila-rapida">
            <select className="ce-int-sel" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">¿Qué pasó?…</option>
              {TIPOS_SEG_INT.map((tp) => (
                <option key={tp.k} value={tp.k}>
                  {tp.t}
                </option>
              ))}
            </select>
            <input className="ce-int-txt" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Comentario (opcional)" />
          </div>
          {/* V85 (maqueta V85, pregunta 3: "sí"; nota del 15-nov: "la fecha se
              ve rara, se ve como apretado") -- la fecha va en su propia
              línea, con botones rápidos; "Otra fecha" abre el calendario. */}
          <div className="ce-int-prox-t">Próximo seguimiento (opcional)</div>
          <div className="ce-int-prox-chips">
            {[
              ["Mañana", 1],
              ["En 3 días", 3],
              ["En una semana", 7],
            ].map(([t, n]) => {
              const f = sumarDiasIso(hoyISO(), n);
              return (
                <button key={t} type="button" className={prox === f && !otraFecha ? "sel" : ""} onClick={() => (setOtraFecha(false), setProx(prox === f ? "" : f))}>
                  {t}
                </button>
              );
            })}
            <button type="button" className={otraFecha ? "sel" : ""} onClick={() => (setOtraFecha(!otraFecha), setProx(""))}>
              Otra fecha…
            </button>
          </div>
          {otraFecha && <input className="ce-int-prox-fecha" type="date" value={prox} min={hoyISO()} onChange={(e) => setProx(e.target.value)} />}
          {prox && <div className="ce-int-prox-v">Escribirle de nuevo el {fechaCursoCorta(prox)}</div>}
          <button className="btn btn-primary vj-btn ce-int-guardar ce-int-guardar-ancho" onClick={anotar}>
            Guardar
          </button>
        </div>
      )}

      {yo?.esTitular && (
        <div className="vj-borrar" style={{ marginTop: 14 }}>
          {borrando ? (
            <>
              <b>¿Borrar a {x.nombre} de Interesados?</b>
              <div className="hint-text">No se puede deshacer. Queda anotado en la bitácora.{est ? " Su ficha de estudiante no se toca." : ""}</div>
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button className="btn vj-btn vj-rojo" onClick={async () => (await ops.borrarInteresado(x)) && cerrar()}>
                  Sí, borrar
                </button>
                <button className="btn secondary vj-btn" onClick={() => setBorrando(false)}>
                  No
                </button>
              </div>
            </>
          ) : (
            <button className="btn secondary vj-mini vj-rojo-txt" onClick={() => setBorrando(true)}>
              Borrar este interesado…
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}

// V80 (maqueta V81, preguntas 3 y 5: "ok") -- escoger un curso abierto antes
// de inscribir o de mandar el link. Primero las fechas del curso que le
// interesa, después las de los otros cursos. Sin ningún curso abierto, lo
// dice y lleva a crear uno.
export function ElegirCurso({ db, x, modo, ir, cerrar, alInscribir, alMandar, avisar }) {
  const [elegida, setElegida] = useState(null);
  const [mandando, setMandando] = useState("");
  const suyo = cursoDe(db, x);
  const abiertos = db.cursos
    .filter((c) => c.activo)
    .flatMap((c) => fechasDe(db, c.id, { soloFuturas: true }).map((f) => ({ f, c, q: quedan(db, f) })));
  const deSuyo = abiertos.filter((o) => suyo && o.c.id === suyo.id);
  const otros = abiertos.filter((o) => !suyo || o.c.id !== suyo.id).sort((a, b) => a.f.inicio.localeCompare(b.f.inicio));
  const link = modo === "link";
  const sel = abiertos.find((o) => o.f.id === elegida);
  const fila = (o, conNombre) => {
    const llena = o.q === 0;
    const off = link && llena;
    return (
      <label key={o.f.id} className={`ce-elegir-op${elegida === o.f.id ? " sel" : ""}${off ? " off" : ""}`}>
        <input type="radio" name={`elegir-${x.id}`} disabled={off} checked={elegida === o.f.id} onChange={() => setElegida(o.f.id)} />
        <span>
          <b>
            {conNombre ? `${o.c.nombre} · ` : ""}lunes {fechaCorta(o.f.inicio)} {o.f.inicio.slice(0, 4)}
          </b>
          <small>{llena ? (link ? "Llena" : "Llena · quedaría en espera") : o.q == null ? "Sin límite de cupo" : `Quedan ${o.q} ${o.q === 1 ? "cupo" : "cupos"}`}</small>
        </span>
      </label>
    );
  };
  async function mandar(por) {
    setMandando(por);
    try {
      await alMandar(sel.f, por);
    } catch (e) {
      avisar(e.message || "No se pudo enviar.");
    }
    setMandando("");
  }
  if (!abiertos.length)
    return (
      <div className="ce-elegir">
        <b>No hay ningún curso abierto{suyo ? ` de ${suyo.nombre}` : ""}.</b>
        <div className="hint-text" style={{ margin: "4px 0 10px" }}>
          Cuando abras uno, aquí te sale para {link ? "enviarle el link" : "inscribirlo"}.
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-primary vj-btn" onClick={() => ir("cursos")}>
            Crear curso
          </button>
          <button className="btn secondary vj-btn" onClick={cerrar}>
            Cerrar
          </button>
        </div>
      </div>
    );
  return (
    <div className="ce-elegir">
      <b>{link ? "¿Qué curso le mandas?" : "¿En qué curso lo inscribes?"}</b>
      {suyo && <div className="ce-elegir-g">{suyo.nombre}</div>}
      {suyo && !deSuyo.length && <div className="hint-text" style={{ margin: "4px 0 0" }}>No hay ningún curso abierto de {suyo.nombre}.</div>}
      {deSuyo.map((o) => fila(o, false))}
      {otros.length > 0 && <div className="ce-elegir-g">{suyo ? "Otros cursos abiertos" : "Cursos abiertos"}</div>}
      {otros.map((o) => fila(o, true))}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        {link ? (
          <>
            {x.cel && (
              <button className="btn vj-btn ce-wa" disabled={!sel || !!mandando} onClick={() => mandar("whatsapp")}>
                <IconoWA on /> Por WhatsApp
              </button>
            )}
            {x.correo && (
              <button className="btn btn-primary vj-btn" disabled={!sel || !!mandando} onClick={() => mandar("correo")}>
                {mandando === "correo" ? "Enviando…" : "Por correo"}
              </button>
            )}
          </>
        ) : (
          <button className="btn btn-primary vj-btn" disabled={!sel} onClick={() => alInscribir(sel.f)}>
            Seguir con la inscripción
          </button>
        )}
        <button className="btn secondary vj-btn" onClick={cerrar}>
          Cancelar
        </button>
      </div>
      {link && !x.correo && <div className="hint-text">No tiene correo: ponlo en "Editar datos" para poder mandárselo por ahí.</div>}
    </div>
  );
}
