"use client";

import { useState } from "react";
import FechaNacimiento from "@/components/FechaNacimiento";
import { Atras, Buscar, CampoCel } from "@/components/viajes/Piezas";
import { ESCUELAS, pasosIniciales, soloDigitos, hoyISO, fechasDe, textoCupo, fechaCursoCorta, quedan, linkWhatsApp } from "@/lib/estudiantes/modelo";
import { formatoCel, formatoCedula, celValido, primerNombre } from "@/lib/viajes/modelo";
import { nuevoId } from "@/lib/estudiantes/datos";

// Registrar un estudiante a mano. La persona se busca en Buzos (los de
// Buceos) o se crea nueva, y queda en los dos apps ("53. si y viceversa").
// Desde Interesados, llega con su nombre, celular y curso ya puestos.
export function Nuevo({ db, p, ops, ir, avisar, interesadoId, fechaId }) {
  const interesado = interesadoId ? db.interesados.find((x) => x.id === interesadoId) : null;
  const cursos = db.cursos.filter((c) => c.activo);
  // V80 (maqueta V81, "3. ok"): la fecha que se escogió antes de inscribir.
  const fechaPre = fechaId ? (db.fechas || []).find((x) => x.id === fechaId && x.activo) : null;
  const cursoInt = interesado ? cursos.find((c) => c.nombre.toLowerCase() === String(interesado.curso || "").toLowerCase()) : null;
  // V76 (pedido explícito: "tiene que halar su cedula cuando sea
  // inscrito como estudiante", y "tienen que estar conectadas estas
  // listas... las de interesados y estudiantes ya en cursos y demas") --
  // antes, al inscribir desde Interesados, siempre arrancaba como
  // "persona nueva" con la cédula en blanco, aunque esa persona ya
  // estuviera en Buzos (porque ya es buzo, o porque ya hizo otro curso
  // antes). Ahora, si su celular ya está en Buzos, se usa ese registro
  // (con su cédula, correo, etc.) en vez de pedirla de nuevo.
  const buzoDeInteresado = interesado?.cel ? db.buzos.find((b) => soloDigitos(b.cel) === soloDigitos(interesado.cel)) : null;
  const [q, setQ] = useState(interesado?.nombre || "");
  const [buzo, setBuzo] = useState(buzoDeInteresado || null);
  const [nueva, setNueva] = useState(!buzoDeInteresado && interesado ? { nombre: interesado.nombre, doc: "", pasaporte: "", cel: interesado.cel ? formatoCel(interesado.cel) : "", correo: "", nac: "", direccion: "", emergencia: "" } : null);
  const primero = (fechaPre && cursos.find((c) => c.id === fechaPre.cursoId)) || cursoInt || cursos[0];
  const [f, setF] = useState({
    cursoId: primero?.id || "",
    escuela: primero?.escuelas?.[0] || "",
    instructor: "",
    fechaInicio: hoyISO(),
    // V55: la fecha sale de las fechas del curso ("64"); si no hay, lista de espera.
    cual: fechaPre?.id || "",
    buceosPrevios: "",
    precio: primero?.precio == null ? "" : String(primero.precio),
  });
  const [guardando, setGuardando] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const curso = cursos.find((c) => c.id === f.cursoId);
  const fechas = curso ? fechasDe(db, curso.id) : [];
  // Sin el SQL de la V55 todavía no hay fechas: se escribe a mano como antes.
  // V101 ("53. sí"): ya no hay lista de espera: si no hay fecha con cupo, se escribe la fecha.
  const cual = f.cual === "espera" ? "mano" : f.cual || (db.sinFechas ? "mano" : fechas.find((x) => quedan(db, x) !== 0)?.id ?? "mano");
  const fechaSel = fechas.find((x) => x.id === cual);

  const t = q.trim().toLowerCase();
  const td = soloDigitos(q);
  const resultados =
    t.length >= 2
      ? db.buzos
          .filter((b) => (b.nombre || "").toLowerCase().includes(t) || (td.length >= 4 && (soloDigitos(b.doc).includes(td) || soloDigitos(b.cel).includes(td))) || (b.pasaporte || "").toLowerCase().includes(t))
          .slice(0, 8)
      : [];

  function cambiarCurso(id) {
    const c = cursos.find((x) => x.id === id);
    setF((x) => ({ ...x, cursoId: id, cual: "", escuela: c?.escuelas?.includes(x.escuela) ? x.escuela : c?.escuelas?.[0] || "", precio: c?.precio == null ? "" : String(c.precio) }));
  }

  async function guardar() {
    if (!buzo && !nueva) return avisar("Escoge o agrega a la persona.");
    if (nueva && !nueva.nombre.trim()) return avisar("Falta el nombre.");
    if (nueva && !celValido(nueva.cel)) return avisar("Falta el celular completo.");
    if (!curso) return avisar("Escoge el curso.");
    if (nueva && nueva.doc && db.buzos.some((b) => soloDigitos(b.doc) === soloDigitos(nueva.doc))) return avisar("Esa cédula ya está en la base: búscala arriba.");
    setGuardando(true);
    const buzoNuevo = nueva
      ? {
          id: nuevoId(),
          nombre: nueva.nombre.trim(),
          doc: nueva.doc ? formatoCedula(nueva.doc) : "",
          pasaporte: nueva.pasaporte || "",
          cel: soloDigitos(nueva.cel),
          correo: nueva.correo.trim(),
          nac: nueva.nac,
          direccion: nueva.direccion.trim(),
          emergencia: nueva.emergencia.trim(),
          tallas: {},
          abono: 0,
          staff: false,
        }
      : null;
    const est = {
      id: nuevoId(),
      buzoId: buzoNuevo ? buzoNuevo.id : buzo.id,
      cursoId: curso.id,
      curso: curso.nombre,
      escuela: ESCUELAS.length === 1 ? ESCUELAS[0] : f.escuela,
      instructor: f.instructor || fechaSel?.instructor || "",
      fechaInicio: cual === "mano" ? f.fechaInicio : fechaSel ? fechaSel.inicio : "",
      fechaId: fechaSel ? fechaSel.id : null,
      buceosPrevios: f.buceosPrevios === "" ? null : Number(f.buceosPrevios),
      pasos: pasosIniciales(curso),
      examen: curso.llevaExamen ? "pendiente" : "na",
      precio: f.precio === "" ? null : Number(f.precio),
      pagos: [],
      comprobantes: [],
      etapas: {},
      numeroCert: "",
      seguimiento: [],
      estado: cual === "espera" ? "espera" : "curso",
      via: "mano",
      interesadoId: interesado?.id || null,
      creadoEn: new Date().toISOString(),
    };
    const ok = await ops.crearEst(est, buzoNuevo, interesado);
    setGuardando(false);
    if (ok) {
      avisar("Estudiante registrado");
      ir(`estudiante:${est.id}`);
    }
  }

  return (
    <>
      <Atras onClick={() => ir(interesado ? "interesados" : "estudiantes")}>{interesado ? "Interesados" : "Estudiantes"}</Atras>
      <h1 className="page-title">Nuevo estudiante</h1>

      <div className="ce-etapa">
        <h4>1. La persona</h4>
        {buzo ? (
          <>
            <div className="ce-ck">
              <span>
                <b>{buzo.nombre}</b>
                <div className="hint-text" style={{ margin: 0 }}>
                  {[buzo.doc || buzo.pasaporte, buzo.cel ? formatoCel(buzo.cel) : ""].filter(Boolean).join(" · ")}
                </div>
              </span>
              <button className="btn secondary vj-mini" onClick={() => setBuzo(null)}>
                Cambiar
              </button>
            </div>
            {/* V76 (pedido explícito: "Antes me confirme los datos del
                cliente y que haya un boton con un mensaje predeterminado
                para whatsapp" -- maqueta V77, "4. ok si"). */}
            <div className="ce-confirma">
              <div className="ce-confirma-t">Confirma antes de inscribir</div>
              <div className="ce-confirma-fila">
                <span>Nombre</span>
                <span>{buzo.nombre}</span>
              </div>
              <div className="ce-confirma-fila">
                <span>{buzo.doc ? "Cédula" : "Documento"}</span>
                <span className={buzo.doc || buzo.pasaporte ? "" : "ce-confirma-falta"}>{buzo.doc || buzo.pasaporte || "Falta"}</span>
              </div>
              <div className="ce-confirma-fila">
                <span>Celular</span>
                <span className={buzo.cel ? "" : "ce-confirma-falta"}>{buzo.cel ? formatoCel(buzo.cel) : "Falta"}</span>
              </div>
              <div className="ce-confirma-fila">
                <span>Correo</span>
                <span className={buzo.correo ? "" : "ce-confirma-falta"}>{buzo.correo || "Falta"}</span>
              </div>
              <div className="ce-confirma-fila">
                <span>Curso</span>
                <span>{curso?.nombre || ""}</span>
              </div>
              {celValido(buzo.cel) && (
                <a
                  className="btn vj-btn ce-wa ce-confirma-wa"
                  href={linkWhatsApp(buzo.cel, `Hola ${primerNombre(buzo.nombre)}, para inscribirte en ${curso?.nombre || "el curso"} te pido que me confirmes: tu nombre completo, tu cédula (o pasaporte) y tu correo. ¡Gracias!`)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Pedirle que confirme por WhatsApp
                </a>
              )}
            </div>
          </>
        ) : nueva ? (
          <div className="ce-form">
            <label>
              Nombre completo
              <input value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} autoFocus />
            </label>
            <div className="ce-form-fila">
              <label>
                Cédula
                <input value={nueva.doc} onChange={(e) => setNueva({ ...nueva, doc: e.target.value })} placeholder="000-0000000-0" />
              </label>
              <label>
                Celular
                <CampoCel value={nueva.cel} onChange={(v) => setNueva({ ...nueva, cel: v })} />
              </label>
            </div>
            <div className="ce-form-fila">
              <label>
                Correo
                <input value={nueva.correo} onChange={(e) => setNueva({ ...nueva, correo: e.target.value })} />
              </label>
              <label>
                Fecha de nacimiento
                <FechaNacimiento value={nueva.nac} onChange={(v) => setNueva({ ...nueva, nac: v })} />
              </label>
            </div>
            <label>
              Dirección
              <input value={nueva.direccion} onChange={(e) => setNueva({ ...nueva, direccion: e.target.value })} />
            </label>
            <label>
              Contacto de emergencia
              <input value={nueva.emergencia} onChange={(e) => setNueva({ ...nueva, emergencia: e.target.value })} placeholder="Nombre, celular y qué es suyo" />
            </label>
            <button className="btn secondary vj-mini" onClick={() => setNueva(null)}>
              Buscar en Buzos en vez de esto
            </button>
          </div>
        ) : (
          <>
            <Buscar value={q} onChange={setQ} placeholder="Buscar en Buzos por nombre, cédula o celular…" autoFocus />
            {resultados.map((b) => (
              <button key={b.id} className="ce-est" onClick={() => setBuzo(b)}>
                <div className="ce-est-t">
                  <b>{b.nombre}</b>
                  {db.estudiantes.some((e) => e.buzoId === b.id && !["entregada", "avisado", "cancelado"].includes(e.estado)) && <span className="ce-chip alm">Ya tiene un curso abierto</span>}
                </div>
                <div className="ce-est-m">{[b.doc || b.pasaporte, b.cel ? formatoCel(b.cel) : "", b.nivel].filter(Boolean).join(" · ")}</div>
              </button>
            ))}
            {t.length >= 2 && !resultados.length && <div className="hint-text">No está en Buzos.</div>}
            <button className="btn secondary vj-btn" style={{ marginTop: 8 }} onClick={() => setNueva({ nombre: q.trim() && !/\d/.test(q) ? q.trim() : "", doc: /\d{6,}/.test(td) && td.length === 11 ? q : "", pasaporte: "", cel: "", correo: "", nac: "", direccion: "", emergencia: "" })}>
              + Persona nueva
            </button>
          </>
        )}
      </div>

      <div className="ce-etapa">
        <h4>2. El curso</h4>
        <div className="ce-form">
          <label>
            Curso
            <select value={f.cursoId} onChange={(e) => cambiarCurso(e.target.value)}>
              {cursos.map((c) => (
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
                  {(curso?.escuelas?.length ? curso.escuelas : ESCUELAS).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Fecha
              <select value={cual} onChange={(e) => set("cual", e.target.value)}>
                {fechas.map((x) => (
                  <option key={x.id} value={x.id} disabled={quedan(db, x) === 0}>
                    {fechaCursoCorta(x.inicio)} {x.inicio.slice(0, 4)} · {textoCupo(db, x)}
                  </option>
                ))}
                <option value="mano">Otra fecha (escribirla)</option>
              </select>
            </label>
            {cual === "mano" && !db.sinFechas && !fechas.some((x) => quedan(db, x) !== 0) && (
              <div className="hint-text" style={{ flexBasis: "100%" }}>
                {curso?.nombre || "Este curso"} no tiene fechas abiertas con cupo. Crea el curso en Cursos › Crear curso, o escribe la fecha.
              </div>
            )}
            {cual === "mano" && (
              <label>
                Fecha de inicio
                <input type="date" value={f.fechaInicio} onChange={(e) => set("fechaInicio", e.target.value)} />
              </label>
            )}
          </div>
          <label>
            Instructor
            <select value={f.instructor} onChange={(e) => set("instructor", e.target.value)}>
              <option value="">Todavía no se sabe</option>
              {db.instructores
                .filter((i) => i.activo)
                .map((i) => (
                  <option key={i.id}>{i.nombre}</option>
                ))}
            </select>
          </label>
          <div className="ce-form-fila">
            <label>
              Buceos antes del curso
              <input inputMode="numeric" value={f.buceosPrevios} onChange={(e) => set("buceosPrevios", e.target.value.replace(/\D/g, ""))} placeholder="0" />
            </label>
            <label>
              Precio (RD$)
              <input inputMode="numeric" value={f.precio} disabled={!p.precio} onChange={(e) => set("precio", e.target.value.replace(/[^\d.]/g, ""))} placeholder={curso?.precio == null ? "Sin precio" : ""} />
            </label>
          </div>
        </div>
      </div>
      <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={guardando} onClick={guardar}>
        {guardando ? "Guardando…" : "Registrar estudiante"}
      </button>
    </>
  );
}
