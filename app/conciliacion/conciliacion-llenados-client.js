"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatFecha, formatFechaSolo } from "@/lib/format";
import { IconCheck } from "@/components/icons";
import NotasConciliacion from "@/components/NotasConciliacion";
import NombreUsuario from "@/components/NombreUsuario";

// V145 (maqueta V184 pestaña 2, "sí"): conciliación de llenados por factura.
// "Ver llenados" abre los llenados de esa factura (sin el No. del llenado:
// "este No. ¿de qué es? creo que no hace falta"), con el total de tanques
// para compararlo con la factura de ADM. Conciliar va con el color de App
// Interno (el botón primario ya es grafito en este app).
const POR_PAGINA = 30;

const clave = (f) => String(f ?? "").trim().toUpperCase();
const normal = (x) =>
  String(x ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const tanques = (n) => `${Number(n || 0).toLocaleString("es-DO")} ${Number(n) === 1 ? "tanque" : "tanques"}`;

function porGas(lista) {
  const m = new Map();
  for (const l of lista) {
    const g = l.tipo_gas || "Aire";
    m.set(g, (m.get(g) || 0) + Number(l.cantidad || 0));
  }
  return [...m.entries()];
}

function rangoFechas(lista) {
  if (!lista.length) return "";
  const a = formatFechaSolo(lista[0].created_at);
  const b = formatFechaSolo(lista[lista.length - 1].created_at);
  return a === b ? `Llenados del ${a}` : `Llenados del ${a} al ${b}`;
}

function errorSQL(e) {
  return /llenados_conciliacion|conciliar_factura_llenados|nota_conciliacion_llenados|schema cache|Could not find|does not exist/i.test(e?.message || "");
}

export default function ConciliacionLlenadosClient({ llenados, conciliacionesIniciales, faltaSQL, soloVer }) {
  const supabase = useMemo(() => createClient(), []);
  const [conc, setConc] = useState(() => {
    const m = {};
    for (const c of conciliacionesIniciales || []) m[clave(c.factura)] = c;
    return m;
  });
  const [pest, setPest] = useState("por");
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState("viejas");
  const [cuantos, setCuantos] = useState(POR_PAGINA);
  const [abiertas, setAbiertas] = useState({});
  const [trabajando, setTrabajando] = useState(null);
  const [deshacer, setDeshacer] = useState(null);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");

  // Las facturas (juntas por No. de factura, sin importar mayúsculas ni espacios).
  const facturas = useMemo(() => {
    const m = new Map();
    for (const l of llenados || []) {
      const k = clave(l.factura_no);
      if (!l.facturado || !k) continue;
      if (!m.has(k)) m.set(k, { clave: k, numero: String(l.factura_no).trim(), llenados: [] });
      m.get(k).llenados.push(l);
    }
    return [...m.values()];
  }, [llenados]);
  const sinFacturar = useMemo(() => (llenados || []).filter((l) => !l.facturado || !clave(l.factura_no)), [llenados]);

  const por = facturas.filter((f) => !conc[f.clave]?.conciliada_en);
  const hechas = facturas.filter((f) => !!conc[f.clave]?.conciliada_en);

  const coincide = (f) => {
    const t = normal(q).trim();
    if (!t) return true;
    const texto = normal(
      [f.numero, ...f.llenados.map((l) => `${l.tipo_gas} ${l.nota || ""} ${l.nombre_usuario_snapshot || ""}`), ...((conc[f.clave]?.notas || []).map((n) => n?.texto))].join(" ")
    );
    return t.split(/\s+/).every((p) => texto.includes(p));
  };

  const lista = useMemo(() => {
    const base = (pest === "por" ? por : hechas).filter(coincide);
    if (pest === "hechas") return [...base].sort((a, b) => String(conc[b.clave]?.conciliada_en).localeCompare(String(conc[a.clave]?.conciliada_en)));
    return orden === "nuevas" ? [...base].reverse() : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pest, q, orden, facturas, conc]);
  const visibles = lista.slice(0, cuantos);

  const sinFacturarVisibles = useMemo(() => {
    const t = normal(q).trim();
    const l = !t ? sinFacturar : sinFacturar.filter((x) => t.split(/\s+/).every((p) => normal(`${x.tipo_gas} ${x.nota || ""} ${x.nombre_usuario_snapshot || ""}`).includes(p)));
    return orden === "nuevas" ? [...l].reverse() : l;
  }, [sinFacturar, q, orden]);

  function avisar(t) {
    setAviso(t);
    setTimeout(() => setAviso(""), 2600);
  }

  async function cambiar(f, conciliar) {
    setError("");
    setTrabajando(f.clave);
    const { data, error: e } = await supabase.rpc("conciliar_factura_llenados", { p_factura: f.clave, p_conciliar: conciliar });
    setTrabajando(null);
    setDeshacer(null);
    if (e) return setError(errorSQL(e) ? "Falta correr en Supabase el SQL de la V145 (todo_v145_una_sola_vez.sql)." : e.message || "No se pudo guardar.");
    setConc((prev) => ({
      ...prev,
      [f.clave]: { ...(prev[f.clave] || { factura: f.clave, notas: [] }), conciliada_en: data?.conciliada_en || null, conciliada_por_nombre: data?.conciliada_por_nombre || null },
    }));
    avisar(conciliar ? `Factura ${f.numero} conciliada. Pasó a "Conciliadas".` : `Factura ${f.numero} volvió a "Por conciliar".`);
  }

  async function guardarNota(f, texto) {
    const { data, error: e } = await supabase.rpc("nota_conciliacion_llenados", { p_factura: f.clave, p_texto: texto });
    if (e) return { error: errorSQL(e) ? "Falta correr en Supabase el SQL de la V145 (todo_v145_una_sola_vez.sql)." : e.message || "No se pudo guardar la nota." };
    setConc((prev) => ({ ...prev, [f.clave]: { ...(prev[f.clave] || { factura: f.clave }), notas: Array.isArray(data) ? data : [] } }));
    return { notas: data };
  }

  const cambiarPest = (p) => {
    setPest(p);
    setCuantos(POR_PAGINA);
  };

  return (
    <>
      <div className="conc-pestanas" role="tablist">
        <button role="tab" aria-selected={pest === "por"} onClick={() => cambiarPest("por")}>
          Por conciliar ({por.length.toLocaleString("es-DO")})
        </button>
        <button role="tab" aria-selected={pest === "hechas"} onClick={() => cambiarPest("hechas")}>
          Conciliadas ({hechas.length.toLocaleString("es-DO")})
        </button>
        <button role="tab" aria-selected={pest === "sin"} onClick={() => cambiarPest("sin")}>
          Sin facturar ({sinFacturar.length.toLocaleString("es-DO")})
        </button>
      </div>

      <div className="conc-filtros">
        <input
          type="search"
          placeholder={pest === "sin" ? "Buscar por gas, nota o quién lo registró" : "Buscar por factura, gas, nota o quién lo registró"}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setCuantos(POR_PAGINA);
          }}
          aria-label="Buscar"
        />
        {pest !== "hechas" && (
          <select value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Orden de la lista">
            <option value="viejas">Más viejas primero</option>
            <option value="nuevas">Más nuevas primero</option>
          </select>
        )}
      </div>

      {error && <div className="error-box" style={{ marginBottom: 10 }}>{error}</div>}

      {pest === "sin" ? (
        <>
          <p className="hint-text" style={{ marginTop: 0 }}>
            Los llenados que todavía no tienen No. de factura. Se marcan como facturados en Llenados de tanque.
          </p>
          {!sinFacturarVisibles.length ? (
            <div className="empty">{q ? "Nada con esa búsqueda." : "Todos los llenados tienen su No. de factura."}</div>
          ) : (
            <div className="card">
              <div className="conc-llenados" style={{ marginTop: 0, border: 0, padding: 0 }}>
                {sinFacturarVisibles.slice(0, cuantos).map((l) => (
                  <div key={l.id} className="conc-llenado">
                    <b>{l.tipo_gas || "Aire"}</b> · {tanques(l.cantidad)}
                    {l.facturado && <span className="badge" style={{ marginLeft: 6 }}>Facturado sin No.</span>}
                    <div className="m">
                      {formatFecha(l.created_at)} · registrado por {l.nombre_usuario_snapshot || "—"}
                    </div>
                    {l.nota && <div className="m">Nota: {l.nota}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
          {sinFacturarVisibles.length > cuantos && (
            <button className="btn btn-secondary conc-mas" onClick={() => setCuantos((n) => n + POR_PAGINA)}>
              Ver más ({(sinFacturarVisibles.length - cuantos).toLocaleString("es-DO")})
            </button>
          )}
        </>
      ) : (
        <>
          {!visibles.length && (
            <div className="empty">
              {q ? "Nada con esa búsqueda." : pest === "por" ? "No queda ninguna factura por conciliar." : "Todavía no se ha conciliado ninguna factura."}
            </div>
          )}

          {visibles.map((f) => {
            const c = conc[f.clave];
            const abierta = !!abiertas[f.clave];
            const total = f.llenados.reduce((a, l) => a + Number(l.cantidad || 0), 0);
            return (
              <div key={f.clave} className={`card conc-orden${c?.conciliada_en ? " conc-hecha" : ""}`}>
                <div className="conc-cabeza">
                  <div className="conc-num">
                    <span>Factura</span>
                    <b>{f.numero}</b>
                  </div>
                </div>

                <div className="conc-codigos">
                  <span className="conc-etq">Llenados</span>
                  {porGas(f.llenados).map(([g, n]) => (
                    <div key={g} className="conc-codigo">
                      <b>{g}</b>
                      <span>· {tanques(n)}</span>
                    </div>
                  ))}
                </div>

                <div className="conc-datos">{rangoFechas(f.llenados)}</div>

                {abierta && (
                  <div className="conc-llenados">
                    {f.llenados.map((l) => (
                      <div key={l.id} className="conc-llenado">
                        <b>{l.tipo_gas || "Aire"}</b> · {tanques(l.cantidad)}
                        <div className="m">
                          {formatFecha(l.created_at)} · registrado por {l.nombre_usuario_snapshot || "—"}
                        </div>
                        {l.nota && <div className="m">Nota: {l.nota}</div>}
                      </div>
                    ))}
                    <div className="conc-total">
                      Total: {tanques(total)} en {f.llenados.length} {f.llenados.length === 1 ? "llenado" : "llenados"}
                    </div>
                  </div>
                )}

                <NotasConciliacion notas={c?.notas} puede={!soloVer && !faltaSQL} guardar={(t) => guardarNota(f, t)} />

                {c?.conciliada_en && (
                  <div className="conc-quien">
                    Conciliada por <NombreUsuario nombre={c.conciliada_por_nombre} /> el {formatFechaSolo(c.conciliada_en)}
                  </div>
                )}

                <div className="conc-acciones">
                  <button className="btn btn-secondary" onClick={() => setAbiertas((p) => ({ ...p, [f.clave]: !abierta }))}>
                    {abierta ? "Ocultar llenados" : "Ver llenados"}
                  </button>
                  {!soloVer &&
                    (c?.conciliada_en ? (
                      deshacer === f.clave ? (
                        <>
                          <button className="btn btn-danger" disabled={trabajando === f.clave} onClick={() => cambiar(f, false)}>
                            Sí, deshacer
                          </button>
                          <button className="btn btn-secondary" onClick={() => setDeshacer(null)}>
                            No
                          </button>
                        </>
                      ) : (
                        <button className="btn btn-secondary" disabled={faltaSQL} onClick={() => setDeshacer(f.clave)}>
                          Deshacer
                        </button>
                      )
                    ) : (
                      <button className="btn btn-primary conc-btn-ok" disabled={faltaSQL || trabajando === f.clave} onClick={() => cambiar(f, true)}>
                        {trabajando === f.clave ? (
                          "Conciliando…"
                        ) : (
                          <>
                            <IconCheck size={17} /> Conciliar
                          </>
                        )}
                      </button>
                    ))}
                </div>
              </div>
            );
          })}

          {lista.length > cuantos && (
            <button className="btn btn-secondary conc-mas" onClick={() => setCuantos((n) => n + POR_PAGINA)}>
              Ver más ({(lista.length - cuantos).toLocaleString("es-DO")})
            </button>
          )}
        </>
      )}

      {aviso && (
        <div className="conc-aviso" role="status">
          {aviso}
        </div>
      )}
    </>
  );
}
