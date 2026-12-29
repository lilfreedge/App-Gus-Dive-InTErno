"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { textoCotizacion } from "@/lib/conciliacion";
import { claveFacturaTexto, motivoSalto, numeroDeOrdenTexto, resultadoBot } from "@/lib/bot-conciliacion";
import { esNombreDeBot } from "@/components/NombreUsuario";
import { IconCangrejoBot, IconCheck, IconGear } from "@/components/icons";

// V151 (maqueta V191, "1. aprobado, pero que me permita ver el detalle de lo que
// cuadra, no cuadra y demás", 28-dic): la caja de Bot Gus en Conciliación. Revisa
// contra ADM una factura a la vez (se ve el avance y se puede parar), y cada
// renglón del resumen se abre con el detalle: lo que pide la orden y lo que cobra ADM.
const POR_VEZ = 10;

async function pedir(cuerpo) {
  try {
    const r = await fetch("/api/app-clientes/conciliacion-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || "No se pudo revisar. Prueba otra vez.", fatal: j.fatal !== false, campos: j.campos };
  } catch {
    return { error: "Sin conexión. Prueba otra vez.", fatal: true };
  }
}

function cuando(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dia = (x) => x.toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const hora = d.toLocaleTimeString("es-DO", { timeZone: "America/Santo_Domingo", hour: "numeric", minute: "2-digit" });
  if (dia(d) === dia(new Date())) return `hoy, ${hora}`;
  return `${d.toLocaleDateString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "short" })}, ${hora}`;
}

function juntar(ordenes) {
  const m = new Map();
  for (const o of ordenes) {
    const k = motivoSalto(o) ? o.id : claveFacturaTexto(o.factura);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(o);
  }
  return [...m.values()];
}

// Una factura con lo que pide la orden y lo que cobra ADM.
function Detalle({ ords, tipo, puede, trabajando, conciliar }) {
  const o = ords[0];
  const r = tipo === "salto" ? null : o.conciliacion_bot || {};
  const salto = tipo === "salto" ? motivoSalto(o) : null;
  const factura = String(o.factura || "").trim();
  return (
    <div className="bot-det">
      <div className="bot-det-cab">
        <b>{salto === "cotizacion" ? textoCotizacion(factura) : salto === "sin_factura" ? (factura ? `Factura ${factura}` : "Sin factura") : `Factura ${factura}`}</b>
        <span>
          {ords.map((x, i) => (
            <span key={x.id}>
              {i > 0 ? " · " : ""}
              <Link href={`/app-clientes/ordenes/${x.id}`}>No. {numeroDeOrdenTexto(x)}</Link>
            </span>
          ))}
        </span>
      </div>
      {salto && (
        <p className="bot-det-nota">
          {o.cliente_nombre_snapshot || "—"} · {salto === "sin_codigos" ? "No tiene códigos a cobrar: revísala tú." : "Falta el No. de factura. Se pone en la ficha de la orden."}
        </p>
      )}
      {r && (
        <>
          <table className="bot-tabla">
            <thead>
              <tr>
                <th></th>
                <th>{ords.length > 1 ? "Órdenes" : "Orden"}</th>
                <th>ADM</th>
              </tr>
            </thead>
            <tbody>
              <tr className={r.cliente_bien === false && r.cliente_adm ? "mal" : ""}>
                <td>Cliente</td>
                <td>{r.cliente_orden || "—"}</td>
                <td>{r.cliente_adm || "—"}</td>
              </tr>
              {(r.lineas || []).map((l) => (
                <tr key={l.codigo} className={l.bien ? "" : "mal"}>
                  <td>
                    <b>{l.codigo}</b> {l.descripcion}
                  </td>
                  <td>{l.orden}</td>
                  <td>{l.adm || "No está"}</td>
                </tr>
              ))}
              {(r.extras || []).map((l, i) => (
                <tr key={`x${i}`} className="de-mas">
                  <td>
                    <b>{l.codigo}</b> {l.descripcion}
                  </td>
                  <td>—</td>
                  <td>{l.repetido ? `${l.cantidad} de más` : l.cantidad}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {tipo === "no_cuadra" && r.nota && <p className="bot-det-nota mal">{r.nota}</p>}
          {r.sin_anulada && tipo === "cuadra" && <p className="bot-det-nota">ADM no dice si está anulada: míralo antes de conciliar.</p>}
          {tipo === "cuadra" && puede && (
            <button className="btn btn-secondary bot-det-btn" disabled={!!trabajando} onClick={() => conciliar(ords)}>
              <IconCheck size={16} /> {ords.length > 1 ? `Conciliar las ${ords.length}` : "Conciliar"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Ajustes({ inicial, alGuardar, alProbar }) {
  const [v, setV] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [factura, setFactura] = useState("");
  const [probando, setProbando] = useState(false);
  const [prueba, setPrueba] = useState(null);

  async function cambiar(k, valor) {
    const antes = v;
    const nuevo = { ...v, [k]: valor };
    setV(nuevo);
    setGuardando(true);
    setError("");
    const r = await pedir({ accion: "guardar", ...nuevo });
    setGuardando(false);
    if (r.error) {
      setV(antes);
      setError(r.error);
    } else alGuardar(nuevo);
  }

  async function probar() {
    setProbando(true);
    setPrueba(null);
    const r = await pedir({ accion: "probar", factura });
    setPrueba(r);
    setProbando(false);
    if (r.ok) alProbar();
  }

  return (
    <div className="bot-ajustes">
      {[
        ["de_noche", "Revisar solo todas las noches", "De madrugada, con la tienda cerrada"],
        ["conciliar", "Conciliar las que cuadran", v.conciliar ? "Prendido: las concilia él" : "Apagado: solo las marca y tú concilias"],
      ].map(([k, t, d]) => (
        <div key={k} className="switch-row bot-aj">
          <div>
            <div className="switch-label">{t}</div>
            <small>{d}</small>
          </div>
          <label className="switch">
            <input type="checkbox" checked={!!v[k]} disabled={guardando} onChange={(e) => cambiar(k, e.target.checked)} aria-label={t} />
            <span className="slider" />
          </label>
        </div>
      ))}
      {error && <div className="error-msg">{error}</div>}
      <div className="bot-aj">
        <div className="switch-label">Probar la conexión con ADM</div>
        <div className="bot-probar">
          <input value={factura} onChange={(e) => setFactura(e.target.value)} placeholder="No. de factura (opcional)" aria-label="No. de factura para probar" inputMode="text" />
          <button className="btn btn-secondary" disabled={probando} onClick={probar}>
            {probando ? "Probando…" : "Probar"}
          </button>
        </div>
        {prueba?.error && <div className="error-msg">{prueba.error}</div>}
        {prueba?.campos && (
          <div className="bot-prueba">
            <b>Mándale esto a Claude para ajustarlo</b>
            <div>Son solo los nombres de los campos de ADM, sin datos de la factura.</div>
            <textarea readOnly rows={5} value={prueba.campos} aria-label="Nombres de los campos de ADM" onFocus={(e) => e.target.select()} />
          </div>
        )}
        {prueba?.ok && (
          <div className="bot-prueba">
            <b>
              Leí la factura {prueba.numero}
              {prueba.anulada ? " (anulada)" : ""}
            </b>
            <div>{prueba.cliente || "Sin cliente"}</div>
            {prueba.lineas.map((l, i) => (
              <div key={i}>
                {l.cantidad} × <b>{l.codigo || "—"}</b> {l.nombre}
              </div>
            ))}
            {prueba.avisos.map((a) => (
              <div key={a} className="mal">
                {a}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function BotConciliacion({ ordenes, alActualizar, conciliar, trabajando, bot }) {
  const [ajustes, setAjustes] = useState(bot.ajustes);
  const [verAjustes, setVerAjustes] = useState(false);
  const [corre, setCorre] = useState(null); // { i, total, factura }
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [cuantos, setCuantos] = useState(POR_VEZ);
  const [confirmar, setConfirmar] = useState(false);
  const parar = useRef(false);

  const r = useMemo(() => {
    const ultima = ordenes.reduce((m, o) => (String(o.conciliacion_bot?.revision || "") > m ? o.conciliacion_bot.revision : m), "");
    const g = { hechas: [], cuadra: [], no_cuadra: [], sin_factura: [], sin_codigos: [], nuevas: [] };
    for (const o of ordenes) {
      if (o.conciliada_en) {
        if (ultima && o.conciliacion_bot?.revision === ultima && esNombreDeBot(o.conciliada_por_nombre)) g.hechas.push(o);
        continue;
      }
      const salto = motivoSalto(o);
      if (salto) g[salto === "sin_codigos" ? "sin_codigos" : "sin_factura"].push(o);
      else g[resultadoBot(o)?.estado === "cuadra" ? "cuadra" : resultadoBot(o)?.estado === "no_cuadra" ? "no_cuadra" : "nuevas"].push(o);
    }
    return { ...g, ultima, porRevisar: [...g.cuadra, ...g.no_cuadra, ...g.nuevas] };
  }, [ordenes]);

  async function revisar() {
    const lista = juntar(r.porRevisar);
    const revision = new Date().toISOString();
    parar.current = false;
    setError("");
    setAbierto(null);
    setConfirmar(false);
    setVerAjustes(false);
    const fallos = [];
    for (let i = 0; i < lista.length; i++) {
      if (parar.current) break;
      const f = String(lista[i][0].factura).trim();
      setCorre({ i, total: lista.length, factura: f });
      const x = await pedir({ accion: "revisar", ordenId: lista[i][0].id, revision });
      if (x.error) {
        if (x.fatal) {
          setError(x.error);
          break;
        }
        fallos.push(f);
      } else if (x.ordenes?.length) alActualizar(x.ordenes);
    }
    if (fallos.length) setError(`No pude revisar: ${fallos.join(", ")}.`);
    setCorre(null);
  }

  const filas = [
    ["hechas", r.hechas, r.hechas.length === 1 ? "conciliada por Bot Gus" : "conciliadas por Bot Gus", "ok", "hecha"],
    ["cuadra", r.cuadra, r.cuadra.length === 1 ? "cuadra" : "cuadran", "ok", "cuadra"],
    ["no_cuadra", r.no_cuadra, r.no_cuadra.length === 1 ? "no cuadra" : "no cuadran", "mal", "no_cuadra"],
    ["sin_factura", r.sin_factura, "sin No. de factura", "", "salto"],
    ["sin_codigos", r.sin_codigos, "sin códigos a cobrar", "", "salto"],
  ].filter((f) => f[1].length);
  const yaReviso = !!r.ultima;
  const listo = bot.configurado && !bot.faltaSQL;

  return (
    <div className="card bot-caja">
      <div className="bot-cab">
        <span className="bot-cara">
          <IconCangrejoBot size={26} aria-hidden="true" />
        </span>
        <div className="bot-nombre">
          <b>Bot Gus</b>
          <small aria-live="polite">
            {corre
              ? `Revisando ${corre.i + 1} de ${corre.total} · Factura ${corre.factura}`
              : bot.faltaSQL
              ? "Falta correr en Supabase el SQL de la V151"
              : !bot.configurado
              ? "Falta conectarlo con ADM"
              : yaReviso
              ? `Última revisión: ${cuando(r.ultima)}`
              : "Compara cada factura con ADM"}
          </small>
        </div>
        {bot.esTitular && !bot.faltaSQL && !corre && (
          <button type="button" className="bot-tuerca" aria-label="Ajustes de Bot Gus" aria-expanded={verAjustes} onClick={() => setVerAjustes((x) => !x)}>
            <IconGear size={20} />
          </button>
        )}
      </div>

      {verAjustes && !corre && <Ajustes inicial={ajustes} alGuardar={(n) => setAjustes((a) => ({ ...a, ...n }))} alProbar={() => setAjustes((a) => ({ ...a, ultimo_error: "" }))} />}
      {ajustes.ultimo_error && !corre && !error && !verAjustes && bot.esTitular && <div className="error-msg">No pudo revisar: {ajustes.ultimo_error}</div>}
      {error && <div className="error-msg">{error}</div>}

      {corre ? (
        <>
          <div className="bot-barra">
            <i style={{ width: `${Math.round((corre.i / corre.total) * 100)}%` }} />
          </div>
          <button className="btn btn-secondary bot-btn" onClick={() => (parar.current = true)}>
            Parar
          </button>
        </>
      ) : (
        <>
          {yaReviso &&
            filas.map(([k, ords, texto, color, tipo]) => {
              const grupos = juntar(ords);
              return (
                <div key={k} className="bot-res">
                  <button
                    type="button"
                    className="bot-fila"
                    aria-expanded={abierto === k}
                    onClick={() => {
                      setAbierto(abierto === k ? null : k);
                      setCuantos(POR_VEZ);
                    }}
                  >
                    <b className={color}>{ords.length}</b>
                    <span>{texto}</span>
                    <i aria-hidden="true">{abierto === k ? "▾" : "▸"}</i>
                  </button>
                  {abierto === k && (
                    <div className="bot-lista">
                      {grupos.slice(0, cuantos).map((g) => (
                        <Detalle key={g[0].id} ords={g} tipo={tipo} puede trabajando={trabajando} conciliar={conciliar} />
                      ))}
                      {grupos.length > cuantos && (
                        <button className="btn btn-secondary bot-det-btn" onClick={() => setCuantos((x) => x + POR_VEZ)}>
                          Ver más ({grupos.length - cuantos})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          {yaReviso && r.nuevas.length > 0 && <p className="bot-nuevas">{r.nuevas.length === 1 ? "1 sin revisar todavía" : `${r.nuevas.length} sin revisar todavía`}</p>}

          {listo && yaReviso && r.cuadra.length > 1 && (confirmar ? (
            <div className="conc-confirmar">
              <b>¿Conciliar las {r.cuadra.length} que cuadran?</b>
              <div className="conc-acciones">
                <button
                  className="btn btn-primary conc-btn-ok"
                  disabled={!!trabajando}
                  onClick={async () => {
                    await conciliar(r.cuadra);
                    setConfirmar(false);
                    setAbierto(null);
                  }}
                >
                  {trabajando ? "Conciliando…" : `Sí, conciliar las ${r.cuadra.length}`}
                </button>
                <button className="btn btn-secondary" disabled={!!trabajando} onClick={() => setConfirmar(false)}>
                  No
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn-primary bot-btn conc-btn-ok" disabled={!!trabajando} onClick={() => setConfirmar(true)}>
              <IconCheck size={17} /> Conciliar las {r.cuadra.length} que cuadran
            </button>
          ))}
          {listo && r.porRevisar.length > 0 && !confirmar && (
            <button className={`btn ${yaReviso ? "btn-secondary" : "btn-primary"} bot-btn`} disabled={!!trabajando} onClick={revisar}>
              {yaReviso ? "Revisar otra vez" : r.porRevisar.length === 1 ? "Que Bot Gus revise la que falta" : `Que Bot Gus revise las ${r.porRevisar.length}`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
