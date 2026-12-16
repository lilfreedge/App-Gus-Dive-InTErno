"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconGear, IconLogout, IconEdit } from "@/components/icons";
import {
  PASOS_ADM,
  detectarColumnas,
  leerArticulos,
  ubicacionesDe,
  coincide,
  estadoItem,
  resumen,
  pesos,
  cantidad,
  filasAjustes,
  ENCABEZADO_AJUSTES,
  nombreConteoDeHoy,
  faltaSQLInventario,
  normalizar,
} from "@/lib/inventario";

// V134: Inventario ADMcloud (maquetas V173, V174 y V175). Una sola pantalla
// con vistas: sin conteo abierto (cómo sacar el Excel, Nuevo conteo,
// historial) y con conteo abierto (Contar, Diferencias, Historial).
// Respuestas: al tocar "Listo" pasa a "Contados"; se cuenta una sola vez
// (solo la tienda); el que cuenta ve lo que dice ADM; lo que nadie contó se
// queda como dice ADM; barra blanca con gris, Gus a la izquierda y ADM Cloud
// al lado.

const POR_PAGINA = 50;
const CADA_CUANTO = 15000; // ms: ponerse al día con lo que cuentan los demás

function fechaCorta(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("es-DO", { day: "2-digit", month: "short", year: "numeric" });
}
function hora(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("es-DO", { hour: "numeric", minute: "2-digit" });
}

async function traerItems(supabase, conteoId) {
  const todos = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("inv_items")
      .select("*")
      .eq("conteo_id", conteoId)
      .order("codigo")
      .range(desde, desde + 999);
    if (error) throw error;
    todos.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return todos;
}

async function bajarExcel(conteo, items) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const r = resumen(items);
  const aoa = [
    [`Ajustes de inventario — ${conteo.nombre}`],
    [`${conteo.ubicacion || "Tienda"} · ${r.contados} de ${r.total} contados · faltan ${pesos(r.valorFalta)} · sobran ${pesos(r.valorSobra)}`],
    [],
    ENCABEZADO_AJUSTES,
    ...filasAjustes(items),
  ];
  const hoja = XLSX.utils.aoa_to_sheet(aoa);
  hoja["!cols"] = [{ wch: 18 }, { wch: 44 }, { wch: 14 }, { wch: 10 }, { wch: 11 }, { wch: 14 }, { wch: 20 }, { wch: 12 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, hoja, "Ajustes");
  const todo = [
    ["Código", "Descripción", "Existencia ADM", "Contado", "Contó"],
    ...items
      .filter((it) => it.contado !== null && it.contado !== undefined)
      .map((it) => [it.codigo, it.descripcion || "", Number(it.existencia) || 0, Number(it.contado), it.contado_por_nombre || ""]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(todo), "Todo lo contado");
  const nombre = `Ajustes ${conteo.nombre}`.replace(/[\\/:*?"<>|]/g, "-");
  XLSX.writeFile(wb, `${nombre}.xlsx`);
}

export default function InventarioApp({ yo }) {
  const supabase = useMemo(() => createClient(), []);
  const [cargando, setCargando] = useState(true);
  const [faltaSQL, setFaltaSQL] = useState(false);
  const [error, setError] = useState("");
  const [conteo, setConteo] = useState(null);
  const [items, setItems] = useState([]);
  const [historial, setHistorial] = useState([]);
  const [vista, setVista] = useState("inicio");
  const [aviso, setAviso] = useState("");
  const avisoT = useRef(null);
  const ultimo = useRef(null);

  const avisar = useCallback((m) => {
    setAviso(m);
    clearTimeout(avisoT.current);
    avisoT.current = setTimeout(() => setAviso(""), 2800);
  }, []);

  const cargar = useCallback(async () => {
    setError("");
    try {
      const [{ data: abiertos, error: e1 }, { data: cerrados, error: e2 }] = await Promise.all([
        supabase.from("inv_conteos").select("*").eq("estado", "abierto").limit(1),
        supabase.from("inv_conteos").select("*").eq("estado", "cerrado").order("cerrado_en", { ascending: false }).limit(30),
      ]);
      if (e1 || e2) throw e1 || e2;
      const abierto = (abiertos || [])[0] || null;
      setHistorial(cerrados || []);
      setConteo(abierto);
      if (abierto) {
        const its = await traerItems(supabase, abierto.id);
        setItems(its);
        ultimo.current = its.reduce((m, it) => (it.contado_en && (!m || it.contado_en > m) ? it.contado_en : m), null);
        setVista((v) => (v === "inicio" || v === "nuevo" ? "contar" : v));
      } else {
        setItems([]);
        setVista((v) => (v === "nuevo" || v.startsWith("hist") ? v : "inicio"));
      }
    } catch (e) {
      if (faltaSQLInventario(e)) setFaltaSQL(true);
      else setError("No se pudo cargar el inventario. Revisa la conexión y vuelve a intentar.");
    } finally {
      setCargando(false);
    }
  }, [supabase]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Ponerse al día con lo que cuentan los demás (solo lo que cambió).
  useEffect(() => {
    if (!conteo) return undefined;
    const t = setInterval(async () => {
      if (document.hidden) return;
      let q = supabase.from("inv_items").select("*").eq("conteo_id", conteo.id);
      if (ultimo.current) q = q.gte("contado_en", ultimo.current);
      else q = q.not("contado_en", "is", null);
      const { data, error: e } = await q.limit(1000);
      if (e || !data?.length) return;
      setItems((prev) => {
        const porId = new Map(prev.map((it) => [it.id, it]));
        for (const it of data) porId.set(it.id, it);
        return [...porId.values()];
      });
      ultimo.current = data.reduce((m, it) => (it.contado_en && (!m || it.contado_en > m) ? it.contado_en : m), ultimo.current);
    }, CADA_CUANTO);
    return () => clearInterval(t);
  }, [conteo, supabase]);

  async function guardarConteo(it, valor) {
    const antes = it;
    const nuevo = { ...it, contado: valor, contado_por_nombre: valor === null ? null : yo.corto, contado_en: new Date().toISOString() };
    setItems((prev) => prev.map((x) => (x.id === it.id ? nuevo : x)));
    const { data, error: e } = await supabase
      .from("inv_items")
      .update({ contado: valor, contado_por_nombre: valor === null ? null : yo.corto })
      .eq("id", it.id)
      .select("*")
      .single();
    if (e || !data) {
      setItems((prev) => prev.map((x) => (x.id === it.id ? antes : x)));
      avisar("No se pudo guardar. Revisa la conexión y vuelve a intentar.");
      return false;
    }
    setItems((prev) => prev.map((x) => (x.id === it.id ? data : x)));
    return true;
  }

  async function agregarItem({ codigo, descripcion, valor }) {
    const { data, error: e } = await supabase
      .from("inv_items")
      .insert({
        conteo_id: conteo.id,
        codigo,
        descripcion: descripcion || null,
        existencia: 0,
        agregado: true,
        contado: valor,
        contado_por_nombre: yo.corto,
      })
      .select("*")
      .single();
    if (e) {
      avisar(/duplicate|unique/i.test(e.message || "") ? `El código ${codigo} ya está en este conteo.` : "No se pudo agregar.");
      return false;
    }
    setItems((prev) => [...prev, data]);
    avisar(`${codigo} agregado: ${cantidad(valor)}. Pasó a "Contados".`);
    return true;
  }

  async function cerrarConteo() {
    const { error: e } = await supabase
      .from("inv_conteos")
      .update({ estado: "cerrado", cerrado_por: yo.id, cerrado_por_nombre: yo.corto, cerrado_en: new Date().toISOString() })
      .eq("id", conteo.id);
    if (e) {
      avisar("No se pudo cerrar el conteo.");
      return;
    }
    try {
      await bajarExcel(conteo, items);
    } catch {
      avisar("Se cerró, pero no se pudo bajar el Excel. Bájalo desde el historial.");
    }
    setVista("inicio");
    await cargar();
  }

  async function borrarConteo() {
    const { error: e } = await supabase.from("inv_conteos").delete().eq("id", conteo.id);
    if (e) {
      avisar("No se pudo borrar el conteo.");
      return;
    }
    setVista("inicio");
    await cargar();
  }

  let cuerpo;
  if (cargando) cuerpo = <div className="inv-vacio">Cargando…</div>;
  else if (faltaSQL)
    cuerpo = (
      <div className="error-box">Falta correr el SQL de la V134 en Supabase (todo_v134_una_sola_vez.sql). Después de correrlo, vuelve a abrir esta pantalla.</div>
    );
  else if (error) cuerpo = <div className="error-box">{error}</div>;
  else if (vista === "nuevo")
    cuerpo = <NuevoConteo supabase={supabase} yo={yo} onListo={cargar} onCancelar={() => setVista("inicio")} />;
  else if (vista.startsWith("hist:"))
    cuerpo = <DetalleHistorial supabase={supabase} conteo={historial.find((c) => c.id === vista.slice(5))} onVolver={() => setVista(conteo ? "historial" : "inicio")} />;
  else if (!conteo)
    cuerpo = <Inicio yo={yo} historial={historial} onNuevo={() => setVista("nuevo")} onVer={(id) => setVista(`hist:${id}`)} />;
  else
    cuerpo = (
      <>
        <div className="inv-titulo">
          <b>{conteo.nombre}</b>
          <span>
            {conteo.ubicacion || "Tienda"} · lo abrió {conteo.creado_por_nombre || "alguien"} el {fechaCorta(conteo.creado_en)}
          </span>
        </div>
        <div className="inv-pestanas" role="tablist">
          {[
            ["contar", "Contar"],
            ["diferencias", "Diferencias"],
            ["historial", "Historial"],
          ].map(([k, t]) => (
            <button key={k} role="tab" aria-selected={vista === k} onClick={() => setVista(k)}>
              {t}
            </button>
          ))}
        </div>
        {vista === "contar" && <Contar yo={yo} items={items} onGuardar={guardarConteo} onAgregar={agregarItem} avisar={avisar} />}
        {vista === "diferencias" && <Diferencias yo={yo} conteo={conteo} items={items} onCerrar={cerrarConteo} onBorrar={borrarConteo} />}
        {vista === "historial" && <ListaHistorial historial={historial} onVer={(id) => setVista(`hist:${id}`)} />}
      </>
    );

  return (
    <div className="inv-app">
      <Barra />
      <div className="inv-pagina">{cuerpo}</div>
      {aviso && (
        <div className="inv-aviso" role="status">
          {aviso}
        </div>
      )}
    </div>
  );
}

// Barra blanca con gris: Gus a la izquierda y ADM Cloud al lado (V175).
function Barra() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    function fuera(e) {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false);
    }
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);
  async function salir() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }
  return (
    <div className="inv-barra">
      <div className="inv-barra-in">
        <Link href="/espacio" aria-label="Ir a los apps" className="inv-logo-gus">
          <img src="/logo-gus-icon.png" alt="Gus Dive" />
        </Link>
        <span className="inv-sep" aria-hidden="true" />
        <img src="/logo-adm-cloud.png" alt="ADM Cloud" className="inv-logo-adm" />
        <div className="gear-wrap inv-gear" ref={ref}>
          <button className="gear-btn" onClick={() => setAbierto((o) => !o)} aria-label="Ajustes">
            <IconGear size={18} />
          </button>
          {abierto && (
            <div className="settings-menu">
              <Link href="/mi-perfil" className="settings-menu-link" onClick={() => setAbierto(false)}>
                <IconEdit size={15} /> Mi Perfil
              </Link>
              <Link href="/espacio" className="settings-menu-link" onClick={() => setAbierto(false)}>
                Cambiar de app
              </Link>
              <button className="settings-menu-link settings-menu-danger" onClick={salir}>
                <IconLogout size={15} /> Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PasosADM() {
  return (
    <div className="inv-pasos">
      <b>Cómo sacar el Excel de ADM Cloud</b>
      <ol>
        {PASOS_ADM.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
    </div>
  );
}

function Inicio({ yo, historial, onNuevo, onVer }) {
  return (
    <>
      <div className="card inv-card">
        <b>No hay ningún conteo abierto.</b>
        <p className="hint-text" style={{ margin: "4px 0 0" }}>
          Para hacer inventario, sube el Excel de la tienda que sacas de ADM Cloud. Mientras el conteo esté abierto, todos los que tienen acceso cuentan desde su celular.
        </p>
        {!yo.soloVer && (
          <button className="btn btn-primary inv-btn" onClick={onNuevo}>
            Nuevo conteo
          </button>
        )}
      </div>
      <PasosADM />
      <ListaHistorial historial={historial} onVer={onVer} />
    </>
  );
}

function ListaHistorial({ historial, onVer }) {
  return (
    <div className="card inv-card">
      <b>Historial</b>
      {historial.length === 0 ? (
        <p className="hint-text" style={{ margin: "6px 0 0" }}>Todavía no se ha cerrado ningún conteo.</p>
      ) : (
        historial.map((c) => (
          <button key={c.id} className="inv-hist" onClick={() => onVer(c.id)}>
            <span>
              <b>{c.nombre}</b>
              <small>
                Cerrado el {fechaCorta(c.cerrado_en)} por {c.cerrado_por_nombre || "—"} · {c.total_items} artículos
              </small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        ))
      )}
    </div>
  );
}

function NuevoConteo({ supabase, yo, onListo, onCancelar }) {
  const [archivo, setArchivo] = useState(null);
  const [filas, setFilas] = useState(null);
  const [col, setCol] = useState(null);
  const [ubicacion, setUbicacion] = useState("");
  const [nombre, setNombre] = useState(nombreConteoDeHoy());
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState("");

  async function leer(file) {
    setError("");
    setFilas(null);
    setCol(null);
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer());
      const ws = wb.Sheets[wb.SheetNames[0]];
      const f = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
      const c = detectarColumnas(f);
      setArchivo(file.name);
      setFilas(f);
      setCol(c);
      const ubis = ubicacionesDe(f, c);
      setUbicacion(ubis.length === 1 ? ubis[0] : ubis.includes("Tienda") ? "Tienda" : "");
    } catch {
      setError("No se pudo leer ese archivo. Tiene que ser el Excel que exporta ADM Cloud.");
    }
  }

  const ubis = filas && col ? ubicacionesDe(filas, col) : [];
  const listo = filas && col && !col.faltan.length;
  const articulos = listo ? leerArticulos(filas, col, ubis.length > 1 ? ubicacion || "__ninguna__" : null) : [];
  const valor = articulos.reduce((a, x) => a + (x.existencia || 0) * (x.costo || 0), 0);

  function cambiarColumna(k, idx) {
    const mapa = { ...col.mapa };
    if (idx === "") delete mapa[k];
    else mapa[k] = Number(idx);
    const faltan = [["codigo", "Código"], ["descripcion", "Descripción"], ["existencia", "Existencia"]]
      .filter(([kk]) => mapa[kk] === undefined)
      .map(([, n]) => n);
    setCol({ ...col, mapa, faltan });
  }

  async function abrir() {
    setError("");
    if (!articulos.length) return setError("El archivo no trae artículos.");
    if (!nombre.trim()) return setError("Ponle un nombre al conteo.");
    setGuardando("Abriendo el conteo…");
    const { data: c, error: e1 } = await supabase
      .from("inv_conteos")
      .insert({
        nombre: nombre.trim(),
        ubicacion: ubicacion || articulos[0]?.ubicacion || "Tienda",
        archivo,
        total_items: articulos.length,
        creado_por_nombre: yo.corto,
      })
      .select("*")
      .single();
    if (e1 || !c) {
      setGuardando("");
      return setError(
        /unique|duplicate/i.test(e1?.message || "") ? "Ya hay un conteo abierto. Ciérralo antes de abrir otro." : "No se pudo abrir el conteo."
      );
    }
    for (let i = 0; i < articulos.length; i += 500) {
      setGuardando(`Subiendo artículos… ${Math.min(i + 500, articulos.length)} de ${articulos.length}`);
      const lote = articulos.slice(i, i + 500).map((a) => ({
        conteo_id: c.id,
        codigo: a.codigo,
        descripcion: a.descripcion,
        linea: a.linea,
        marca: a.marca,
        unidad: a.unidad,
        existencia: a.existencia,
        costo: a.costo,
      }));
      const { error: e2 } = await supabase.from("inv_items").insert(lote);
      if (e2) {
        // No se queda un conteo a medias.
        await supabase.from("inv_conteos").delete().eq("id", c.id);
        setGuardando("");
        return setError("No se pudieron subir todos los artículos. Vuelve a intentar.");
      }
    }
    setGuardando("");
    onListo();
  }

  return (
    <>
      <div className="card inv-card">
        <b>Nuevo conteo</b>
        <label htmlFor="inv-archivo">Excel de ADM Cloud</label>
        <input id="inv-archivo" type="file" accept=".xlsx,.xls,.csv" onChange={(e) => leer(e.target.files?.[0])} disabled={!!guardando} />
        {col && col.faltan.length > 0 && (
          <div className="inv-columnas">
            <p className="hint-text" style={{ margin: "8px 0 4px" }}>
              No encontré estas columnas: {col.faltan.join(", ")}. Dime cuál es cuál:
            </p>
            {[
              ["codigo", "Código"],
              ["descripcion", "Descripción"],
              ["existencia", "Existencia"],
              ["costo", "Costo (opcional)"],
            ].map(([k, n]) => (
              <div key={k} className="inv-col-fila">
                <span>{n}</span>
                <select value={col.mapa[k] ?? ""} onChange={(e) => cambiarColumna(k, e.target.value)}>
                  <option value="">—</option>
                  {col.encabezados.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Columna ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
        {listo && ubis.length > 1 && (
          <>
            <label htmlFor="inv-ubi">Este archivo trae más de una ubicación. ¿Cuál cuentas?</label>
            <select id="inv-ubi" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)}>
              <option value="">Escoge</option>
              {ubis.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </>
        )}
        {listo && articulos.length > 0 && (
          <div className="inv-leido">
            <b>{articulos.length.toLocaleString("es-DO")} artículos</b> de {ubicacion || articulos[0]?.ubicacion || "la tienda"} · valor {pesos(valor)}
          </div>
        )}
        {listo && (
          <>
            <label htmlFor="inv-nombre">Nombre del conteo</label>
            <input id="inv-nombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </>
        )}
        {error && <div className="error-box">{error}</div>}
        {guardando && <div className="hint-text" style={{ marginTop: 10 }}>{guardando}</div>}
        <div className="inv-acciones">
          <button className="btn btn-primary" onClick={abrir} disabled={!listo || !articulos.length || !!guardando}>
            Abrir conteo
          </button>
          <button className="btn btn-secondary" onClick={onCancelar} disabled={!!guardando}>
            Cancelar
          </button>
        </div>
      </div>
      <PasosADM />
    </>
  );
}

function Contar({ yo, items, onGuardar, onAgregar, avisar }) {
  const [q, setQ] = useState("");
  const [pest, setPest] = useState("por");
  const [cuantos, setCuantos] = useState(POR_PAGINA);
  const [borr, setBorr] = useState({});
  const [nuevo, setNuevo] = useState(null);

  const ordenados = useMemo(
    () => [...items].sort((a, b) => normalizar(a.descripcion || a.codigo).localeCompare(normalizar(b.descripcion || b.codigo), "es")),
    [items]
  );
  const hechos = items.filter((it) => it.contado !== null && it.contado !== undefined).length;
  const lista = ordenados.filter(
    (it) => (pest === "por" ? it.contado === null || it.contado === undefined : it.contado !== null && it.contado !== undefined) && coincide(it, q)
  );
  const visibles = lista.slice(0, cuantos);

  useEffect(() => setCuantos(POR_PAGINA), [q, pest]);

  async function listo(it) {
    const txt = String(borr[it.id] ?? "").trim();
    if (txt === "" || !/^\d+([.,]\d+)?$/.test(txt)) {
      avisar("Pon la cantidad primero.");
      return;
    }
    const valor = Number(txt.replace(",", "."));
    const ok = await onGuardar(it, valor);
    if (ok) {
      setBorr((b) => ({ ...b, [it.id]: "" }));
      avisar(`${it.codigo}: ${cantidad(valor)}. Pasó a "Contados".`);
    }
  }

  async function corregir(it) {
    const ok = await onGuardar(it, null);
    if (ok) avisar(`${it.codigo} volvió a "Por contar".`);
  }

  const sinResultados = q.trim() && !ordenados.some((it) => coincide(it, q));

  return (
    <>
      <input
        className="inv-buscar"
        type="search"
        placeholder="Buscar por código o descripción"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Buscar"
      />
      <div className="inv-progreso">
        <span>
          <b>{hechos.toLocaleString("es-DO")}</b> de {items.length.toLocaleString("es-DO")} contados
        </span>
        <div className="inv-barra-prog">
          <i style={{ width: `${items.length ? (hechos / items.length) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="inv-pestanas inv-pestanas-chicas" role="tablist">
        <button role="tab" aria-selected={pest === "por"} onClick={() => setPest("por")}>
          Por contar ({(items.length - hechos).toLocaleString("es-DO")})
        </button>
        <button role="tab" aria-selected={pest === "hechos"} onClick={() => setPest("hechos")}>
          Contados ({hechos.toLocaleString("es-DO")})
        </button>
      </div>

      {visibles.map((it) =>
        pest === "por" ? (
          <div key={it.id} className="inv-item">
            <div className="inv-item-txt">
              <b>{it.codigo}</b> {it.descripcion}
              <small>ADM: {cantidad(it.existencia)}{it.agregado ? " · No está en el archivo de ADM" : ""}</small>
            </div>
            {!yo.soloVer && (
              <div className="inv-cnt">
                <input
                  inputMode="decimal"
                  placeholder="0"
                  value={borr[it.id] ?? ""}
                  onChange={(e) => setBorr((b) => ({ ...b, [it.id]: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && listo(it)}
                  aria-label={`Cuántos hay de ${it.descripcion || it.codigo}`}
                />
                <button onClick={() => listo(it)}>Listo</button>
              </div>
            )}
          </div>
        ) : (
          <div key={it.id} className="inv-item">
            <div className="inv-item-txt">
              <b>{it.codigo}</b> {it.descripcion}
              <small>
                ADM: {cantidad(it.existencia)} · contó {it.contado_por_nombre || "—"} {hora(it.contado_en)}
              </small>
              {!yo.soloVer && (
                <button className="inv-corregir" onClick={() => corregir(it)}>
                  Corregir
                </button>
              )}
            </div>
            <div className="inv-total">{cantidad(it.contado)}</div>
          </div>
        )
      )}
      {lista.length > cuantos && (
        <button className="btn btn-secondary inv-mas" onClick={() => setCuantos((n) => n + POR_PAGINA)}>
          Ver más ({(lista.length - cuantos).toLocaleString("es-DO")})
        </button>
      )}
      {!visibles.length && !sinResultados && (
        <div className="inv-vacio">{q ? "Nada con esa búsqueda aquí." : pest === "por" ? "Ya se contó todo." : "Todavía no se ha contado nada."}</div>
      )}
      {sinResultados && !yo.soloVer && (
        nuevo ? (
          <AgregarItem
            inicial={nuevo}
            onCancelar={() => setNuevo(null)}
            onAgregar={async (d) => {
              const ok = await onAgregar(d);
              if (ok) {
                setNuevo(null);
                setQ("");
              }
            }}
          />
        ) : (
          <button className="inv-agregar" onClick={() => setNuevo(q.trim().toUpperCase())}>
            No está en la lista: agregar "{q.trim()}"
          </button>
        )
      )}
      {sinResultados && yo.soloVer && <div className="inv-vacio">Nada con esa búsqueda.</div>}
    </>
  );
}

function AgregarItem({ inicial, onAgregar, onCancelar }) {
  const [codigo, setCodigo] = useState(inicial);
  const [descripcion, setDescripcion] = useState("");
  const [valor, setValor] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="card inv-card">
      <b>Agregar algo que no está en el archivo de ADM</b>
      <label htmlFor="inv-n-cod">Código</label>
      <input id="inv-n-cod" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
      <label htmlFor="inv-n-desc">Descripción (opcional)</label>
      <input id="inv-n-desc" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
      <label htmlFor="inv-n-cant">Cuántos hay</label>
      <input id="inv-n-cant" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
      {err && <div className="error-box">{err}</div>}
      <div className="inv-acciones">
        <button
          className="btn btn-primary"
          onClick={() => {
            const c = codigo.trim();
            const v = valor.trim();
            if (!c) return setErr("Pon el código.");
            if (!/^\d+([.,]\d+)?$/.test(v)) return setErr("Pon cuántos hay.");
            onAgregar({ codigo: c, descripcion: descripcion.trim(), valor: Number(v.replace(",", ".")) });
          }}
        >
          Agregar
        </button>
        <button className="btn btn-secondary" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

const FILTROS = [
  ["dif", "Con diferencia"],
  ["falta", "Faltan"],
  ["sobra", "Sobran"],
  ["sin", "Sin contar"],
  ["igual", "Iguales"],
];

function TablaDiferencias({ items }) {
  const [fil, setFil] = useState("dif");
  const [cuantos, setCuantos] = useState(POR_PAGINA);
  const conEstado = useMemo(() => items.map((it) => ({ it, s: estadoItem(it) })), [items]);
  const pasa = (s) => (fil === "dif" ? s.e === "falta" || s.e === "sobra" : s.e === fil);
  const cuenta = (k) => conEstado.filter(({ s }) => (k === "dif" ? s.e === "falta" || s.e === "sobra" : s.e === k)).length;
  const lista = conEstado
    .filter(({ s }) => pasa(s))
    .sort((a, b) => Math.abs(b.s.valor || 0) - Math.abs(a.s.valor || 0) || normalizar(a.it.descripcion).localeCompare(normalizar(b.it.descripcion), "es"));
  const r = resumen(items);

  useEffect(() => setCuantos(POR_PAGINA), [fil]);

  return (
    <>
      <div className="inv-chips">
        {FILTROS.map(([k, t]) => (
          <button key={k} aria-pressed={fil === k} onClick={() => setFil(k)}>
            {t} ({cuenta(k).toLocaleString("es-DO")})
          </button>
        ))}
      </div>
      {lista.slice(0, cuantos).map(({ it, s }) => (
        <div key={it.id} className="inv-item">
          <div className="inv-item-txt">
            <b>{it.codigo}</b> {it.descripcion}
            <small>
              ADM: {cantidad(it.existencia)}
              {s.e !== "sin" ? ` · Contado: ${cantidad(it.contado)}` : " · nadie lo ha contado"}
              {it.agregado ? " · No está en ADM" : ""}
            </small>
          </div>
          {s.e !== "sin" && s.e !== "igual" && (
            <div className={`inv-dif inv-${s.e}`}>
              {s.dif > 0 ? "+" : ""}
              {cantidad(s.dif)}
              <small>{s.valor !== null ? pesos(s.valor) : "sin costo"}</small>
            </div>
          )}
        </div>
      ))}
      {lista.length > cuantos && (
        <button className="btn btn-secondary inv-mas" onClick={() => setCuantos((n) => n + POR_PAGINA)}>
          Ver más ({(lista.length - cuantos).toLocaleString("es-DO")})
        </button>
      )}
      {!lista.length && <div className="inv-vacio">Nada aquí.</div>}
      <div className="card inv-card inv-totales">
        <div>
          <span>Contados</span>
          <b>
            {r.contados.toLocaleString("es-DO")} de {r.total.toLocaleString("es-DO")}
          </b>
        </div>
        <div>
          <span>Faltan</span>
          <b className="inv-falta">{pesos(r.valorFalta)}</b>
        </div>
        <div>
          <span>Sobran</span>
          <b className="inv-sobra">{pesos(r.valorSobra)}</b>
        </div>
        <div className="inv-neto">
          <span>Diferencia en pesos</span>
          <b>{pesos(r.neto)}</b>
        </div>
        <small className="hint-text">Con el costo promedio del Excel de ADM. Lo que nadie contó se queda como dice ADM.</small>
      </div>
    </>
  );
}

function Diferencias({ yo, conteo, items, onCerrar, onBorrar }) {
  const [confirmar, setConfirmar] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const sin = items.filter((it) => it.contado === null || it.contado === undefined).length;
  return (
    <>
      <TablaDiferencias items={items} />
      <div className="inv-acciones">
        <button className="btn btn-secondary" onClick={() => bajarExcel(conteo, items)}>
          Bajar Excel de ajustes (hasta ahora)
        </button>
      </div>
      {yo.esJefe && !yo.soloVer && (
        <div className="card inv-card">
          {confirmar === "cerrar" ? (
            <>
              <b>¿Cerrar el conteo?</b>
              <p className="hint-text" style={{ margin: "4px 0 0" }}>
                Ya no se va a poder contar más en este conteo.{sin ? ` Faltan ${sin.toLocaleString("es-DO")} por contar: se quedan como dice ADM y no salen en los ajustes.` : ""} Se baja el Excel con los ajustes para ponerlos en ADM.
              </p>
              <div className="inv-acciones">
                <button
                  className="btn btn-primary"
                  disabled={trabajando}
                  onClick={async () => {
                    setTrabajando(true);
                    await onCerrar();
                    setTrabajando(false);
                  }}
                >
                  Sí, cerrar y bajar el Excel
                </button>
                <button className="btn btn-secondary" onClick={() => setConfirmar("")}>
                  No
                </button>
              </div>
            </>
          ) : confirmar === "borrar" ? (
            <>
              <b>¿Borrar este conteo?</b>
              <p className="hint-text" style={{ margin: "4px 0 0" }}>Se pierde todo lo contado. Úsalo solo si se subió el archivo equivocado.</p>
              <div className="inv-acciones">
                <button
                  className="btn btn-danger"
                  disabled={trabajando}
                  onClick={async () => {
                    setTrabajando(true);
                    await onBorrar();
                    setTrabajando(false);
                  }}
                >
                  Sí, borrarlo
                </button>
                <button className="btn btn-secondary" onClick={() => setConfirmar("")}>
                  No
                </button>
              </div>
            </>
          ) : (
            <div className="inv-acciones" style={{ marginTop: 0 }}>
              <button className="btn btn-primary" onClick={() => setConfirmar("cerrar")}>
                Cerrar conteo y bajar Excel de ajustes
              </button>
              <button className="inv-link-rojo" onClick={() => setConfirmar("borrar")}>
                Borrar este conteo
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function DetalleHistorial({ supabase, conteo, onVolver }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!conteo) return;
    traerItems(supabase, conteo.id)
      .then(setItems)
      .catch(() => setErr("No se pudo cargar este conteo."));
  }, [conteo, supabase]);
  if (!conteo) return <div className="inv-vacio">No se encontró ese conteo.</div>;
  return (
    <>
      <button className="back-link inv-volver" onClick={onVolver}>
        ← Regresar
      </button>
      <div className="inv-titulo">
        <b>{conteo.nombre}</b>
        <span>
          Cerrado el {fechaCorta(conteo.cerrado_en)} por {conteo.cerrado_por_nombre || "—"} · {conteo.archivo || ""}
        </span>
      </div>
      {err && <div className="error-box">{err}</div>}
      {!items && !err && <div className="inv-vacio">Cargando…</div>}
      {items && (
        <>
          <div className="inv-acciones">
            <button className="btn btn-primary" onClick={() => bajarExcel(conteo, items)}>
              Bajar Excel de ajustes
            </button>
          </div>
          <TablaDiferencias items={items} />
        </>
      )}
    </>
  );
}
