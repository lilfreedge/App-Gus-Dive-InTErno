"use client";

import { PresupuestosCurso } from "./PresupuestoHoja";
import { Fragment, useState, useRef, useEffect } from "react";
import { IconEdit, IconPlus } from "@/components/icons";
import { PASOS, ESCUELAS, rd, nombrePaso } from "@/lib/estudiantes/modelo";
import { nuevoId } from "@/lib/estudiantes/datos";
import { CATEGORIAS_BASE, agruparCursos, categoriaDe } from "@/lib/estudiantes/categorias";
import LienzoFirma from "./LienzoFirma";
import CampoHora24 from "@/components/CampoHora24";
import { DIAS_CATALOGO, HORA_TEORIA, limpiarPlantilla, semanaDePlantilla } from "@/lib/estudiantes/itinerario";

// Base de datos (Más › Base de datos, V55: "ponme en 'más' un botón de base
// de datos, donde figuren base de datos de los cursos que damos, para poder
// editar, borrar o agregar. Yo seré el único que va a poder borrar"; "este
// listado de cursos así como lo vemos debe de figurar en más > base de datos
// > cursos"). Cursos (precio, pasos y cómo es la semana) e instructores.
export function Cursos({ db, p, yo, ops, ir }) {
  const [seccion, setSeccion] = useState("cursos");
  const [edit, setEdit] = useState(null);
  // V121 (con foto del catálogo: "no me está dejando editar aquí"): el
  // formulario se abre arriba de la lista; con un curso de más abajo parecía
  // que "Editar" no hacía nada. Ahora la pantalla sube hasta el formulario.
  const refEdit = useRef(null);
  useEffect(() => {
    if (edit) refEdit.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [edit?.id]);
  const activos = db.cursos.filter((c) => c.activo);
  const inactivos = db.cursos.filter((c) => !c.activo);
  // V122 (maqueta V130): las categorías (Catálogo › Categorías).
  const cats = db.categorias?.length ? db.categorias : CATEGORIAS_BASE;

  return (
    <>
      <a className="back-link" onClick={() => ir("mas")} style={{ cursor: "pointer" }}>
        ← Más
      </a>
      <h1 className="page-title">Catálogo de cursos</h1>
      <div className="vj-tabs" style={{ marginBottom: 12 }}>
        <button className={`vj-tab${seccion === "cursos" ? " sel" : ""}`} onClick={() => setSeccion("cursos")}>
          Cursos ({activos.length})
        </button>
        <button className={`vj-tab${seccion === "categorias" ? " sel" : ""}`} onClick={() => setSeccion("categorias")}>
          Categorías ({cats.length})
        </button>
        <button className={`vj-tab${seccion === "instructores" ? " sel" : ""}`} onClick={() => setSeccion("instructores")}>
          Instructores ({db.instructores.filter((i) => i.activo).length})
        </button>
      </div>
      {seccion === "cursos" && (
      <>
      {/* V103 ("quitemos esa sección de poner un mensaje para los cursos"): sin el mensaje de la lista. */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div className="hint-text" style={{ margin: 0 }}>Los cursos que damos. {yo?.esTitular ? "Solo tú puedes borrar." : ""}</div>
        {p.catalogo && !edit && (
          <button className="btn btn-primary vj-btn" onClick={() => setEdit({ id: nuevoId(), nombre: "", escuelas: [...ESCUELAS], precio: null, pasos: PASOS.map((x) => x.k), llevaExamen: true, activo: true, orden: 99, semana: null, grupo: cats[0]?.id || "", nuevo: true })}>
            <IconPlus size={16} /> Nuevo curso
          </button>
        )}
      </div>
      {/* key: si ya había uno abierto y se toca "Editar" en otro, se llenan los datos del nuevo. */}
      <div ref={refEdit} style={{ scrollMarginTop: 70 }}>
        {edit && <EditarCurso key={edit.id} c={edit} ops={ops} yo={yo} cats={cats} cerrar={() => setEdit(null)} />}
      </div>
      <div style={{ marginTop: 12 }}>
        {/* V122 (maqueta V130, "1"): los cursos debajo del título de su categoría. */}
        {agruparCursos(activos, cats).map((g) => (
          <Fragment key={g.id}>
          <div className="ce-cat-t">
            {g.nombre} ({g.lista.length})
          </div>
        {g.lista.map((c) => (
          <div key={c.id} className="ce-curso">
            <div className="ce-est-t">
              <span>
                <b>{c.nombre}</b> <span className="ce-chip curso">{c.precio == null ? "Sin precio" : rd(c.precio)}</span>
                {ESCUELAS.length > 1 && <span className="ce-chip gris">{c.escuelas.join(" · ") || "—"}</span>}
                {c.semana && <span className="ce-chip gris">Itinerario</span>}
              </span>
              {p.catalogo && (
                <button className="btn secondary vj-mini" onClick={() => setEdit(c)}>
                  <IconEdit size={14} /> Editar
                </button>
              )}
            </div>
            <div className="ce-pz">
              {PASOS.map((x) => (
                <span key={x.k} className={c.pasos.includes(x.k) ? "" : "na"}>
                  {x.corto}
                </span>
              ))}
              <span className={c.llevaExamen ? "" : "na"}>Examen</span>
            </div>
          </div>
        ))}
          </Fragment>
        ))}
        {inactivos.length > 0 && (
          <div className="hint-text">
            Quitados:{" "}
            {inactivos.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ", "}
                {c.nombre}
                {p.catalogo && (
                  <>
                    {" "}
                    (<a className="vj-link" onClick={() => ops.guardarCurso({ ...c, activo: true }, false)}>volver a ponerlo</a>)
                  </>
                )}
              </span>
            ))}
          </div>
        )}
      </div>
      </>
      )}

      {seccion === "categorias" && <Categorias db={db} p={p} ops={ops} cats={cats} activos={activos} />}

      {seccion === "instructores" && <Instructores db={db} p={p} ops={ops} />}
    </>
  );
}

// V76 (pedido explícito, con foto: "aqui deberia de tener una ','. deberia
// ser 29,500") -- el precio se ve con comas de miles mientras se escribe.
function formatoPrecioInput(v) {
  const limpio = String(v).replace(/[^\d.]/g, "");
  const punto = limpio.indexOf(".");
  const entero = punto === -1 ? limpio : limpio.slice(0, punto);
  const decimal = punto === -1 ? "" : limpio.slice(punto, punto + 3);
  return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + decimal;
}

// V76 (pedido explícito, con foto: "quita esta parte, el itinerario es lo
// que uno llena antes de eso, Lunes martes miercoles=teoria 1,2 y 3, Jueve=
// examen, viernes+practica piscina, Sabado caleta 1, domingo caleta 2. Si
// se te ocurre alguna manera de mezclarlos avisame") -- se quita el
// itinerario escrito a mano y sale solo de los pasos marcados arriba,
// siguiendo ese mismo orden. "Caleta Nocturno" va el martes de la semana
// siguiente (ver abajo).
// V81 (respuesta: "caleta nocturno normalmente lo hacemos un martes, el
// martes de la semana siguiente cuando empieza"): el lugar 9 es ese martes
// (el lunes de la semana siguiente, lugar 8, va vacío).
const DIA_PASO = ["teoria1", "teoria2", "teoria3", null, "piscina", "caleta1", "caleta2", "", "caletaNocturna"]; // null = jueves (examen)
function semanaDePasos(pasos, llevaExamen) {
  return DIA_PASO.map((k) => (k === null ? (llevaExamen ? "Examen" : "") : k && pasos.includes(k) ? nombrePaso(k) : ""));
}

// V106 (maqueta V110, "139. sí", "140. A") -- el itinerario del curso se
// edita aquí: una fila por paso de clase/mar marcado (y el examen), con su día
// desde el lunes (hasta el domingo de la semana siguiente) y la hora. El
// examen también puede quedar "por cuadrar con el instructor". Se guarda en
// info.itinerario (sin SQL) y vale para los cursos que todavía no tienen su
// itinerario guardado; los que ya lo confirmaron se cambian en su página.
const ORDEN_ITI = ["teoria1", "teoria2", "teoria3", "examen", "piscina", "caleta1", "caleta2", "caletaNocturna"];
const DIA_DE_SIEMPRE = { teoria1: 0, teoria2: 1, teoria3: 2, examen: 3, piscina: 4, caleta1: 5, caleta2: 6, caletaNocturna: 8 };
const NOMBRE_DIA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const nombreDiaCat = (i) => `${NOMBRE_DIA[i % 7]}${i >= 7 ? " siguiente" : ""}`;
const nombreIti = (k) => (k === "examen" ? "Examen" : nombrePaso(k));
const esTeoriaK = (k) => /^teoria/.test(k);
function itiInicial(c) {
  const guardado = Object.fromEntries((limpiarPlantilla(c.info?.itinerario) || []).filter((x) => x.k).map((x) => [x.k, x]));
  return Object.fromEntries(
    ORDEN_ITI.map((k) => {
      const g = guardado[k];
      return [k, g ? { dia: g.cuadrar ? null : g.dia, hora: g.hora || "", cuadrar: g.cuadrar } : { dia: DIA_DE_SIEMPRE[k], hora: esTeoriaK(k) ? HORA_TEORIA : "", cuadrar: false }];
    })
  );
}
const filasIti = (pasos, llevaExamen) => ORDEN_ITI.filter((k) => (k === "examen" ? llevaExamen : pasos.includes(k)));
function plantillaDe(iti, pasos, llevaExamen) {
  return filasIti(pasos, llevaExamen).map((k) => {
    const x = iti[k] || {};
    const cuadrar = k === "examen" && !!x.cuadrar;
    return { k, t: nombreIti(k), dia: cuadrar ? null : x.dia, hora: cuadrar ? "" : x.hora || "", cuadrar, pos: DIA_DE_SIEMPRE[k] };
  });
}
function choquesIti(plantilla) {
  const visto = {};
  const malos = new Set();
  plantilla.forEach((x) => {
    if (x.cuadrar || x.dia == null) return;
    if (visto[x.dia]) {
      malos.add(x.k);
      malos.add(visto[x.dia]);
    } else visto[x.dia] = x.k;
  });
  return malos;
}

function ItinerarioCatalogo({ iti, setIti, pasos, llevaExamen }) {
  const plantilla = plantillaDe(iti, pasos, llevaExamen);
  const malos = choquesIti(plantilla);
  if (!plantilla.length) return <div className="hint-text">Marca arriba las clases y las salidas al mar del curso para armar su itinerario.</div>;
  const cambiar = (k, cambio) => setIti({ ...iti, [k]: { ...iti[k], ...cambio } });
  return (
    <div className="ce-iticat">
      {plantilla.map((x) => {
        const ocupado = new Set(plantilla.filter((y) => y.k !== x.k && !y.cuadrar && y.dia != null).map((y) => y.dia));
        return (
          <div key={x.k} className={`ce-iticat-fila${malos.has(x.k) ? " choca" : ""}`}>
            <b>{x.t}</b>
            <select
              value={x.cuadrar ? "cuadrar" : String(x.dia)}
              onChange={(e) => (e.target.value === "cuadrar" ? cambiar(x.k, { cuadrar: true }) : cambiar(x.k, { cuadrar: false, dia: Number(e.target.value) }))}
            >
              {Array.from({ length: DIAS_CATALOGO }, (_, i) => (
                <option key={i} value={i} disabled={ocupado.has(i)}>
                  {nombreDiaCat(i)}
                  {ocupado.has(i) ? " (ocupado)" : ""}
                </option>
              ))}
              {x.k === "examen" && <option value="cuadrar">Por cuadrar con el instructor</option>}
            </select>
            <CampoHora24 value={x.hora} disabled={x.cuadrar} onChange={(v) => cambiar(x.k, { hora: v })} etiqueta={`Hora de ${x.t}`} />
            {malos.has(x.k) && <small className="ce-iti-rojo">Cae el mismo día que otra actividad</small>}
          </div>
        );
      })}
      <div className="hint-text" style={{ margin: "6px 0 0" }}>
        Los días van desde el lunes en que empieza el curso. La hora es opcional. Vale para los cursos que se abran desde ahora; los que ya están abiertos se cambian en su página (tarjeta Itinerario).
      </div>
    </div>
  );
}

// V76 (pedido explícito: "quiero poner esta parte mas organizada") -- los
// pasos se ven en dos grupos en vez de una sola lista.
const GRUPO_CLASES = ["teoria1", "teoria2", "teoria3", "piscina", "caleta1", "caleta2", "caletaNocturna"];
const GRUPO_ENTREGA = ["record", "identificacion", "foto", "equipos", "gorra"];

// V119 (maqueta V123, "295"): subir, ver, cambiar o quitar el manual del curso.
function ManualCurso({ id, manual, ops, setManual }) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  async function elegir(e) {
    const a = e.target.files?.[0];
    e.target.value = "";
    if (!a) return;
    if (!/pdf/i.test(a.type || "") && !/\.pdf$/i.test(a.name || "")) return setError("Tiene que ser un PDF.");
    setError("");
    setSubiendo(true);
    const r = await ops.subirManual(id, a);
    setSubiendo(false);
    if (r?.error) return setError(r.error);
    if (r?.ruta) setManual({ ruta: r.ruta, nombre: String(a.name || "manual.pdf").slice(0, 120) });
  }
  const input = <input type="file" accept="application/pdf,.pdf" style={{ display: "none" }} onChange={elegir} />;
  return (
    <div>
      {manual?.ruta ? (
        <div className="ce-dato">
          <span>{manual.nombre || "Manual.pdf"}</span>
          <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="btn secondary vj-mini" onClick={() => ops.verArchivo(manual.ruta)}>
              Ver
            </button>
            <label className="btn secondary vj-mini" style={{ cursor: "pointer" }}>
              {subiendo ? "Subiendo…" : "Cambiar"}
              {input}
            </label>
            <button type="button" className="btn secondary vj-mini" onClick={() => setManual(null)}>
              Quitar
            </button>
          </span>
        </div>
      ) : (
        <label className="btn secondary vj-mini" style={{ cursor: "pointer", display: "inline-block" }}>
          {subiendo ? "Subiendo…" : "Subir el manual (PDF)"}
          {input}
        </label>
      )}
      {error && <div className="pb-error">{error}</div>}
      <div className="hint-text" style={{ margin: "4px 0 0" }}>
        Se guarda al darle Guardar. Se le manda a cada estudiante desde su ficha, con el botón "Enviar manual" (nunca sale solo).
      </div>
    </div>
  );
}

// V122 (maqueta V130, "3. Cambiar las categorías"): nombre, orden (↑ ↓),
// agregar y quitar (solo si no tiene cursos).
function Categorias({ db, p, ops, cats, activos }) {
  const [nombres, setNombres] = useState({});
  const [nueva, setNueva] = useState("");
  const cuantos = (cat) => activos.filter((c) => categoriaDe(c, cats)?.id === cat.id).length;
  const mover = (i, d) => {
    const l = [...cats];
    [l[i], l[i + d]] = [l[i + d], l[i]];
    ops.ordenarCategorias(l);
  };
  const guardarNombre = (c) => {
    const t = String(nombres[c.id] ?? c.nombre).trim();
    if (t && t !== c.nombre) ops.guardarCategoria({ ...c, nombre: t }, false, c.nombre);
    setNombres((x) => {
      const y = { ...x };
      delete y[c.id];
      return y;
    });
  };
  return (
    <>
      {db.sinCategorias && <div className="aviso-box" style={{ marginBottom: 10 }}>Para cambiar las categorías falta correr el SQL de la V122 (migration_110) en Supabase.</div>}
      <div className="hint-text" style={{ margin: "0 0 10px" }}>
        Así se separan los cursos en el catálogo, en los links y en el app Gus Dive. La categoría de cada curso se escoge en Cursos › Editar.
      </div>
      <div className="card" style={{ padding: "4px 14px" }}>
        {cats.map((c, i) => {
          const n = cuantos(c);
          return (
            <div key={c.id} className="ce-cat-fila">
              <input
                className="ce-input"
                value={nombres[c.id] ?? c.nombre}
                disabled={!p.catalogo}
                maxLength={40}
                onChange={(e) => setNombres((x) => ({ ...x, [c.id]: e.target.value }))}
                onBlur={() => guardarNombre(c)}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                aria-label="Nombre de la categoría"
              />
              {p.catalogo && (
                <>
                  <button type="button" className="btn secondary vj-mini" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir">
                    ↑
                  </button>
                  <button type="button" className="btn secondary vj-mini" disabled={i === cats.length - 1} onClick={() => mover(i, 1)} aria-label="Bajar">
                    ↓
                  </button>
                </>
              )}
              {n ? (
                <span className="ce-cat-n">
                  {n} curso{n === 1 ? "" : "s"}
                </span>
              ) : (
                p.catalogo && (
                  <button type="button" className="btn secondary vj-mini vj-rojo-txt" onClick={() => ops.borrarCategoria(c)}>
                    Quitar
                  </button>
                )
              )}
            </div>
          );
        })}
        {p.catalogo && (
          <div style={{ display: "flex", gap: 6, padding: "10px 0" }}>
            <input className="ce-input" value={nueva} maxLength={40} onChange={(e) => setNueva(e.target.value)} placeholder="Nombre de la categoría nueva" />
            <button
              className="btn btn-primary vj-mini"
              disabled={!nueva.trim()}
              onClick={() => {
                ops.guardarCategoria({ id: nuevoId(), nombre: nueva.trim(), orden: cats.length + 1 }, true);
                setNueva("");
              }}
            >
              + Nueva categoría
            </button>
          </div>
        )}
      </div>
    </>
  );
}

// V122 (maqueta V137/V138, "3"): cada instructor con su No. de miembro SNSI y
// su firma (dibujada o subida una sola vez). De aquí los toma el récord de
// entrenamiento. Sin migration_112, sale como antes (nombre y Quitar).
function Instructores({ db, p, ops }) {
  const [nuevoInstr, setNuevoInstr] = useState("");
  const [edit, setEdit] = useState(null);
  const [verFirma, setVerFirma] = useState("");
  const conSnsi = db.instructores.some((i) => i.conSnsi);
  return (
    <div className="card" style={{ padding: "4px 14px" }}>
      {db.instructores
        .filter((i) => i.activo)
        .map((i) =>
          edit?.id === i.id ? (
            <EditarInstructor key={i.id} inst={edit} setInst={setEdit} ops={ops} cerrar={() => setEdit(null)} />
          ) : (
            <div key={i.id} className="ce-dato">
              <span style={{ color: "var(--texto)" }}>
                {i.nombre}
                {conSnsi && (
                  <small className={`ce-instr-sub${i.snsi && i.firma ? "" : " falta"}`}>
                    {[i.snsi ? `Miembro SNSI No. ${i.snsi}` : "", i.firma ? "Firma guardada" : ""].filter(Boolean).join(" · ") ||
                      "Falta el No. de miembro SNSI y la firma"}
                    {!!i.snsi !== !!i.firma && (i.snsi ? " · falta la firma" : " · falta el No. SNSI")}
                  </small>
                )}
              </span>
              {p.catalogo && (
                <span style={{ display: "flex", gap: 6 }}>
                  {i.firma && (
                    <button className="btn secondary vj-mini" onClick={async () => setVerFirma((await ops.urlArchivo(i.firma)) || "")}>
                      Ver firma
                    </button>
                  )}
                  <button className="btn secondary vj-mini" onClick={() => setEdit({ ...i })}>
                    {conSnsi ? "Editar" : "Quitar"}
                  </button>
                </span>
              )}
            </div>
          )
        )}
      {verFirma && (
        <div className="ce-instr-firma">
          <img src={verFirma} alt="Firma del instructor" />
          <button type="button" className="btn secondary vj-mini" onClick={() => setVerFirma("")}>
            Cerrar
          </button>
        </div>
      )}
      {p.catalogo && (
        <div style={{ display: "flex", gap: 6, padding: "8px 0" }}>
          <input className="ce-input" value={nuevoInstr} onChange={(e) => setNuevoInstr(e.target.value)} placeholder="Nombre del instructor" />
          <button
            className="btn secondary vj-mini"
            disabled={!nuevoInstr.trim()}
            onClick={() => {
              ops.guardarInstructor({ id: nuevoId(), nombre: nuevoInstr.trim(), activo: true }, true);
              setNuevoInstr("");
            }}
          >
            Agregar
          </button>
        </div>
      )}
    </div>
  );
}

function EditarInstructor({ inst, setInst, ops, cerrar }) {
  const [firmando, setFirmando] = useState(!inst.firma);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setInst((x) => ({ ...x, [k]: v }));
  // Sin migration_112 solo se puede quitar.
  if (!inst.conSnsi)
    return (
      <div className="ce-dato">
        <span>¿Quitar a {inst.nombre}?</span>
        <span style={{ display: "flex", gap: 6 }}>
          <button className="btn secondary vj-mini" onClick={() => (ops.guardarInstructor({ ...inst, activo: false }, false), cerrar())}>
            Sí, quitar
          </button>
          <button className="btn secondary vj-mini" onClick={cerrar}>
            Cancelar
          </button>
        </span>
      </div>
    );
  async function subir(archivo) {
    if (!/^image\/(png|jpeg)$/.test(archivo.type)) return setError("La firma tiene que ser una imagen PNG o JPG.");
    setError("");
    setSubiendo(true);
    const ruta = await ops.subirFirmaInstructor(inst, archivo);
    setSubiendo(false);
    if (ruta) {
      set("firma", ruta);
      setFirmando(false);
    }
  }
  return (
    <div className="ce-etapa" style={{ margin: "8px 0" }}>
      <h4>Editar: {inst.nombre}</h4>
      <div className="ce-form">
        <label>
          Nombre
          <input value={inst.nombre} onChange={(e) => set("nombre", e.target.value)} />
        </label>
        <label>
          Miembro SNSI No.
          <input value={inst.snsi || ""} onChange={(e) => set("snsi", e.target.value.replace(/[^\w-]/g, "").slice(0, 20))} placeholder="Ej. 12345" />
        </label>
        <div>
          <div className="ce-form-l">Firma</div>
          {firmando ? (
            <>
              <LienzoFirma texto={subiendo ? "Guardando…" : "Usar esta firma"} alListo={(blob) => subir(new File([blob], "firma.png", { type: "image/png" }))} />
              <label className="ce-ph-link" style={{ display: "inline-block", marginTop: 6, cursor: "pointer" }}>
                O subir una imagen (PNG o JPG)
                <input type="file" accept="image/png,image/jpeg" hidden onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} />
              </label>
            </>
          ) : (
            <div className="hint-text" style={{ margin: 0 }}>
              Firma guardada.{" "}
              <button type="button" className="ce-ph-link" onClick={() => setFirmando(true)}>
                Cambiarla
              </button>
            </div>
          )}
          {error && <div className="error-msg">{error}</div>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        <button
          className="btn btn-primary vj-btn"
          disabled={!inst.nombre.trim() || subiendo}
          onClick={() => {
            ops.guardarInstructor({ ...inst, nombre: inst.nombre.trim() }, false);
            cerrar();
          }}
        >
          Guardar
        </button>
        <button className="btn secondary vj-btn" onClick={cerrar}>
          Cancelar
        </button>
        <button className="btn secondary vj-btn vj-rojo-txt" onClick={() => (ops.guardarInstructor({ ...inst, activo: false }, false), cerrar())}>
          Quitar instructor
        </button>
      </div>
    </div>
  );
}

function EditarCurso({ c, ops, yo, cats = CATEGORIAS_BASE, cerrar }) {
  const [borrando, setBorrando] = useState(false);
  const [f, setF] = useState({ ...c, precio: c.precio == null ? "" : formatoPrecioInput(String(c.precio)) });
  const [iti, setIti] = useState(() => itiInicial(c));
  const plantilla = plantillaDe(iti, f.pasos, f.llevaExamen);
  const chocan = choquesIti(plantilla).size > 0;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (lista, v) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);
  async function guardar() {
    if (!f.nombre.trim() || chocan) return;
    const { nuevo, ...resto } = f;
    // V106: el itinerario sale de la tabla de abajo (info.itinerario) y los
    // textos por día se arman de ahí.
    const { itinerario: _viejo, ...infoSin } = f.info || {};
    const info = plantilla.length ? { ...infoSin, itinerario: plantilla } : infoSin;
    const semana = semanaDePlantilla(plantilla);
    await ops.guardarCurso({ ...resto, info, nombre: f.nombre.trim(), precio: f.precio === "" ? null : Number(f.precio.replace(/,/g, "")), semana }, !!nuevo);
    cerrar();
  }
  return (
    <div className="ce-etapa">
      <h4>{c.nuevo ? "Nuevo curso" : `Editar: ${c.nombre}`}</h4>
      <div className="ce-form">
        <div className="ce-form-fila">
          <label>
            Nombre
            <input value={f.nombre} onChange={(e) => set("nombre", e.target.value)} autoFocus={!!c.nuevo} />
          </label>
          <label>
            Precio con ITBIS incluidos (RD$)
            <input inputMode="numeric" value={f.precio} onChange={(e) => set("precio", formatoPrecioInput(e.target.value))} placeholder="Sin precio" />
          </label>
        </div>
        {/* V122 (maqueta V130, "2"): la categoría del curso. */}
        <label>
          Categoría
          <select value={categoriaDe(f, cats)?.id || ""} onChange={(e) => set("grupo", e.target.value)}>
            {cats.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nombre}
              </option>
            ))}
          </select>
        </label>
        {/* V103 (maqueta V106; "fíjate el mini mensajito... así es que lo quiero", "no en paréntesis"):
            la etiqueta corta junto al nombre ("Buceo básico"), la misma que ya salía en el app Gus Dive
            (info.nivel). Ahora se cambia aquí y sale también en el link de registro. */}
        <label>
          Descripción corta
          <input value={f.info?.nivel || ""} maxLength={40} onChange={(e) => set("info", { ...(f.info || {}), nivel: e.target.value })} placeholder="Ej. Curso básico para principiantes" />
          <span className="hint-text" style={{ margin: 0, fontWeight: 400 }}>
            Sale como etiqueta al lado del nombre, en el app Gus Dive y en el link de registro. Vacía, no sale nada.
          </span>
        </label>
        {/* V119 (maqueta V123, "295. ok"): el manual del curso (PDF); se le manda
            al estudiante desde su ficha con "Enviar manual". */}
        <div className="ce-pasos-grupo-t">Manual del curso (PDF)</div>
        <ManualCurso id={f.id} manual={f.info?.manual} ops={ops} setManual={(m) => set("info", { ...(f.info || {}), manual: m || null })} />
        {/* V123 (maqueta V148, "11. a"): qué leer para la primera clase; sale en el
            correo del manual en un recuadro rojo. Vacío, no sale. */}
        <label>
          Qué leer para la primera clase
          <input value={f.info?.leer || ""} maxLength={80} onChange={(e) => set("info", { ...(f.info || {}), leer: e.target.value })} placeholder="Ej. los capítulos 1 y 2" />
          <span className="hint-text" style={{ margin: 0, fontWeight: 400 }}>
            Sale en el correo del manual: &quot;Importante: antes de la primera clase debes leer … del manual.&quot; Vacío, no sale.
          </span>
        </label>
        {/* V55: solo SNSI, así que no se escoge escuela. */}
        {ESCUELAS.length > 1 && (
          <>
            <div className="hint-text" style={{ margin: 0 }}>
              Escuelas
            </div>
            <div className="ce-checks">
              {ESCUELAS.map((x) => (
                <label key={x}>
                  <input type="checkbox" checked={f.escuelas.includes(x)} onChange={() => set("escuelas", toggle(f.escuelas, x))} /> {x}
                </label>
              ))}
            </div>
          </>
        )}
        {/* V91 (maqueta v92, aprobada): el paso "Entregado al instructor" con QR; se puede apagar aquí. */}
        <div className="ce-checks">
          <label>
            <input type="checkbox" checked={f.info?.qr_instructor !== false} onChange={(e) => set("info", { ...(f.info || {}), qr_instructor: e.target.checked })} /> Entregar el presupuesto al instructor con QR (el QR vence a los 15 minutos)
          </label>
        </div>
        {/* V98 (maqueta V99, "29. A por ahora"): los presupuestos predeterminados del curso, por cantidad de estudiantes. */}
        <div className="ce-pasos-grupo-t">Presupuestos</div>
        <PresupuestosCurso info={f.info} setInfo={(info) => set("info", info)} />
        <div className="hint-text" style={{ margin: 0 }}>
          Pasos que lleva (los demás le salen al estudiante como N/A)
        </div>
        <div className="ce-pasos-grupo-t">Clases y mar</div>
        <div className="ce-checks">
          {PASOS.filter((x) => GRUPO_CLASES.includes(x.k)).map((x) => (
            <label key={x.k}>
              <input type="checkbox" checked={f.pasos.includes(x.k)} onChange={() => set("pasos", toggle(f.pasos, x.k))} /> {x.t}
            </label>
          ))}
          <label>
            <input type="checkbox" checked={f.llevaExamen} onChange={(e) => set("llevaExamen", e.target.checked)} /> Examen
          </label>
        </div>
        <div className="ce-pasos-grupo-t">Entrega y documentos</div>
        <div className="ce-checks">
          {PASOS.filter((x) => GRUPO_ENTREGA.includes(x.k)).map((x) => (
            <label key={x.k}>
              <input type="checkbox" checked={f.pasos.includes(x.k)} onChange={() => set("pasos", toggle(f.pasos, x.k))} /> {x.t}
            </label>
          ))}
        </div>
        {/* V106 (maqueta V110): el itinerario se edita aquí. */}
        <div className="ce-pasos-grupo-t">Itinerario</div>
        <ItinerarioCatalogo iti={iti} setIti={setIti} pasos={f.pasos} llevaExamen={f.llevaExamen} />
        {chocan && <div className="pb-error" style={{ margin: 0 }}>Dos actividades caen el mismo día. Cambia una para poder guardar.</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-primary vj-btn" onClick={guardar} disabled={chocan}>
            Guardar
          </button>
          <button className="btn secondary vj-btn" onClick={cerrar}>
            Cancelar
          </button>
          {!c.nuevo && yo?.esTitular && !borrando && (
            <button className="btn secondary vj-btn vj-rojo-txt" onClick={() => setBorrando(true)}>
              Borrar este curso
            </button>
          )}
        </div>
        {borrando && (
          <div className="vj-borrar" style={{ marginTop: 8 }}>
            <b>¿Borrar {c.nombre}?</b>
            <div className="hint-text" style={{ color: "#8a2020" }}>
              Se borran también sus fechas. Los estudiantes que lo tomaron se quedan con el nombre del curso. No se puede deshacer.
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <button className="btn danger" style={{ width: "auto", marginTop: 0 }} onClick={async () => (await ops.borrarCurso(c)) && cerrar()}>
                Sí, borrar
              </button>
              <button className="btn secondary vj-btn" onClick={() => setBorrando(false)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
        <div className="hint-text">Los pasos cambian también para los estudiantes que ya están en curso. El precio nuevo sale en los estudiantes nuevos.</div>
      </div>
    </div>
  );
}

