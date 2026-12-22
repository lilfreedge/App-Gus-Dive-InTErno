"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ConInfo from "@/components/ConInfo";
import LoadingLogo from "@/components/LoadingLogo";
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
  cantidad,
  filasAjustes,
  ENCABEZADO_AJUSTES,
  nombreConteoDeHoy,
  faltaSQLInventario,
  normalizar,
  gruposDe,
  grupoDe,
  usaCategorias,
  buscarPorCodigo,
  cantidadRara,
  BUCKET_INVENTARIO,
  rutaOriginal,
} from "@/lib/inventario";

// V134: Inventario ADMcloud (maquetas V173, V174 y V175). Una sola pantalla
// con vistas: sin conteo abierto (cómo sacar el Excel, Nuevo conteo,
// historial) y con conteo abierto (Contar, Cierre, Historial; "Cierre" se llamaba "Diferencias" hasta la V137).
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
    // V138 ("quita ajuste de inventario"): arriba va solo el nombre del inventario.
    [conteo.nombre],
    [`${conteo.ubicacion || "Tienda"} · ${r.contados} de ${r.total} contados · faltan ${r.faltan} · sobran ${r.sobran} · iguales ${r.iguales} · sin contar ${r.sinContar}`],
    [],
    ENCABEZADO_AJUSTES,
    ...filasAjustes(items),
  ];
  const hoja = XLSX.utils.aoa_to_sheet(aoa);
  hoja["!cols"] = [{ wch: 18 }, { wch: 44 }, { wch: 14 }, { wch: 10 }, { wch: 11 }, { wch: 12 }, { wch: 16 }];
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
  // V136 (maqueta V176, "A"): filtro de grupos arriba, dentro del inventario.
  const [grupoSel, setGrupoSel] = useState(null);
  const grupoDeId = useMemo(() => new Map(items.map((it) => [it.id, grupoDe(it, false)])), [items]);
  const gruposInv = useMemo(() => {
    const hechosPor = new Map();
    for (const it of items) {
      if (it.contado === null || it.contado === undefined) continue;
      const k = grupoDeId.get(it.id);
      hechosPor.set(k, (hechosPor.get(k) || 0) + 1);
    }
    return gruposDe(items).map((g) => ({ ...g, hechos: hechosPor.get(g.clave) || 0 }));
  }, [items, grupoDeId]);
  const sel = gruposInv.some((g) => g.clave === grupoSel) ? grupoSel : null;
  const itemsGrupo = useMemo(() => (sel ? items.filter((it) => grupoDeId.get(it.id) === sel) : items), [items, sel, grupoDeId]);
  const totalHechos = items.filter((it) => it.contado !== null && it.contado !== undefined).length;
  const filtroGrupos = (
    <FiltroGrupos grupos={gruposInv} sel={sel} onSel={setGrupoSel} total={items.length} hechos={totalHechos} />
  );
  const nombreGrupo = sel ? gruposInv.find((g) => g.clave === sel)?.nombre : null;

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
      avisar(/duplicate|unique/i.test(e.message || "") ? `El código ${codigo} ya está en este inventario.` : "No se pudo agregar.");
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
      avisar("No se pudo cerrar el inventario.");
      return;
    }
    try {
      await bajarExcel(conteo, items);
    } catch {
      avisar("Se cerró, pero no se pudo descargar el Excel. Descárgalo desde el historial.");
    }
    setVista("inicio");
    await cargar();
  }

  async function borrarConteo() {
    const ruta = conteo.archivo_ruta;
    const { error: e } = await supabase.from("inv_conteos").delete().eq("id", conteo.id);
    if (e) {
      avisar("No se pudo borrar el inventario.");
      return;
    }
    // V138: con el inventario se va su Excel original.
    if (ruta) await supabase.storage.from(BUCKET_INVENTARIO).remove([ruta]).catch(() => {});
    setVista("inicio");
    await cargar();
  }

  let cuerpo;
  if (cargando) cuerpo = null;
  else if (faltaSQL)
    cuerpo = (
      <div className="error-box">Falta correr el SQL de la V134 en Supabase (todo_v134_una_sola_vez.sql). Después de correrlo, vuelve a abrir esta pantalla.</div>
    );
  else if (error) cuerpo = <div className="error-box">{error}</div>;
  else if (vista === "nuevo")
    cuerpo = <NuevoConteo supabase={supabase} yo={yo} onListo={cargar} onCancelar={() => setVista("inicio")} avisar={avisar} />;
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
            ["diferencias", "Cierre"],
            ["historial", "Historial"],
          ].map(([k, t]) => (
            <button key={k} role="tab" aria-selected={vista === k} onClick={() => setVista(k)}>
              {t}
            </button>
          ))}
        </div>
        {vista === "contar" && (
          <Contar
            yo={yo}
            items={items}
            itemsGrupo={itemsGrupo}
            nombreGrupo={nombreGrupo}
            filtro={filtroGrupos}
            onGrupo={setGrupoSel}
            onGuardar={guardarConteo}
            onAgregar={agregarItem}
            avisar={avisar}
          />
        )}
        {vista === "diferencias" && (
          <Diferencias
            supabase={supabase}
            yo={yo}
            conteo={conteo}
            items={items}
            itemsTabla={itemsGrupo}
            filtro={filtroGrupos}
            onCerrar={cerrarConteo}
            onBorrar={borrarConteo}
          />
        )}
        {vista === "historial" && <ListaHistorial historial={historial} onVer={(id) => setVista(`hist:${id}`)} />}
      </>
    );

  // V139: al entrar, la misma pantalla de carga blanca de loading.js hasta que
  // llegan los datos (antes salía el logo y después "Cargando…" en letras).
  if (cargando) return <LoadingLogo fondo="#ffffff" />;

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

// V136: los pasos van dentro de la "i" de "Excel de ADM Cloud" (Nuevo inventario).
function PasosADM() {
  return (
    <div className="inv-pasos-info">
      <b>Cómo sacar el Excel de ADM Cloud</b>
      <ol>
        {PASOS_ADM.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
    </div>
  );
}

// V136 (maqueta V176, "A"): grupos arriba de la lista, con su avance.
function FiltroGrupos({ grupos, sel, onSel, total, hechos }) {
  const fila = useRef(null);
  // Que el grupo escogido (o "Todos") quede a la vista en la fila.
  useEffect(() => {
    const el = fila.current?.querySelector('[aria-pressed="true"]');
    if (el && fila.current) {
      const f = fila.current;
      const izq = el.offsetLeft - f.offsetLeft;
      if (izq < f.scrollLeft || izq + el.offsetWidth > f.scrollLeft + f.clientWidth) f.scrollLeft = Math.max(0, izq - 16);
    }
  }, [sel]);
  if (grupos.length < 2) return null;
  return (
    <div className="inv-chips inv-grupos-fila" role="group" aria-label="Grupos" ref={fila}>
      <button type="button" aria-pressed={sel === null} onClick={() => onSel(null)}>
        Todos <small>{hechos.toLocaleString("es-DO")}/{total.toLocaleString("es-DO")}</small>
      </button>
      {grupos.map((g) => (
        <button key={g.clave} type="button" aria-pressed={sel === g.clave} onClick={() => onSel(sel === g.clave ? null : g.clave)}>
          {g.nombre} <small>{g.hechos}/{g.cantidad}</small>
        </button>
      ))}
    </div>
  );
}

function Inicio({ yo, historial, onNuevo, onVer }) {
  return (
    <>
      <div className="card inv-card">
        <b>No hay ningún inventario abierto.</b>
        <p className="hint-text" style={{ margin: "4px 0 0" }}>
          Para hacer inventario, sube el Excel de la tienda que sacas de ADM Cloud. Mientras el inventario esté abierto, todos los que tienen acceso cuentan desde su celular.
        </p>
        {!yo.soloVer && (
          <button className="btn btn-primary inv-btn" onClick={onNuevo}>
            Nuevo inventario
          </button>
        )}
      </div>
      <ListaHistorial historial={historial} onVer={onVer} />
    </>
  );
}

function ListaHistorial({ historial, onVer }) {
  return (
    <div className="card inv-card">
      <b>Historial</b>
      {historial.length === 0 ? (
        <p className="hint-text" style={{ margin: "6px 0 0" }}>Todavía no se ha cerrado ningún inventario.</p>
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

function NuevoConteo({ supabase, yo, onListo, onCancelar, avisar }) {
  const [archivo, setArchivo] = useState(null);
  const [archivoFile, setArchivoFile] = useState(null);
  const [filas, setFilas] = useState(null);
  const [col, setCol] = useState(null);
  const [ubicacion, setUbicacion] = useState("");
  const [nombre, setNombre] = useState(nombreConteoDeHoy());
  const [nombreTocado, setNombreTocado] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState("");
  // V135 ("quiero todo"): qué se cuenta: todo, por grupos o buscando.
  const [modo, setModo] = useState("todo");
  const [gruposSel, setGruposSel] = useState(() => new Set());
  const [qGrupo, setQGrupo] = useState("");
  const [verTodosGrupos, setVerTodosGrupos] = useState(false);
  const [qBuscar, setQBuscar] = useState("");
  const [busquedas, setBusquedas] = useState([]); // [{ q, codigos: [] }]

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
      setArchivoFile(file);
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
  const articulos = useMemo(
    () => (listo ? leerArticulos(filas, col, ubis.length > 1 ? ubicacion || "__ninguna__" : null) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filas, col, ubicacion, listo]
  );
  const conCat = useMemo(() => usaCategorias(articulos), [articulos]);
  const grupos = useMemo(() => gruposDe(articulos), [articulos]);
  const buscados = useMemo(() => new Set(busquedas.flatMap((b) => b.codigos)), [busquedas]);
  const escogidos =
    modo === "todo"
      ? articulos
      : modo === "grupos"
        ? articulos.filter((a) => gruposSel.has(grupoDe(a, conCat)))
        : articulos.filter((a) => buscados.has(a.codigo));
  const partes =
    modo === "grupos"
      ? grupos.filter((g) => gruposSel.has(g.clave)).map((g) => g.nombre)
      : modo === "buscar"
        ? busquedas.map((b) => b.q)
        : [];
  const nombreSugerido =
    nombreConteoDeHoy() + (partes.length ? ` · ${partes.slice(0, 3).join(", ")}${partes.length > 3 ? ` y ${partes.length - 3} más` : ""}` : "");
  useEffect(() => {
    if (!nombreTocado) setNombre(nombreSugerido);
  }, [nombreSugerido, nombreTocado]);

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
    if (!escogidos.length) return setError(modo === "grupos" ? "Marca por lo menos un grupo." : "Busca y agrega lo que vas a contar.");
    if (!nombre.trim()) return setError("Ponle un nombre al inventario.");
    setGuardando("Abriendo el inventario…");
    const { data: c, error: e1 } = await supabase
      .from("inv_conteos")
      .insert({
        nombre: nombre.trim(),
        ubicacion: ubicacion || articulos[0]?.ubicacion || "Tienda",
        archivo,
        total_items: escogidos.length,
        creado_por_nombre: yo.corto,
      })
      .select("*")
      .single();
    if (e1 || !c) {
      setGuardando("");
      return setError(
        /unique|duplicate/i.test(e1?.message || "") ? "Ya hay un inventario abierto. Ciérralo antes de abrir otro." : "No se pudo abrir el inventario."
      );
    }
    for (let i = 0; i < escogidos.length; i += 500) {
      setGuardando(`Subiendo artículos… ${Math.min(i + 500, escogidos.length)} de ${escogidos.length}`);
      const lote = escogidos.slice(i, i + 500).map((a) => ({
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
    // V138: se guarda el Excel tal cual, para verlo después en el historial.
    setGuardando("Guardando el Excel original…");
    const guardado = await guardarOriginal(supabase, c.id, archivoFile);
    setGuardando("");
    if (!guardado) avisar?.("El inventario se abrió, pero no se pudo guardar el Excel original (falta el SQL de la V138).");
    onListo();
  }

  return (
    <>
      <div className="card inv-card">
        <b>Nuevo inventario</b>
        <ConInfo style={{ margin: "14px 0 6px" }} texto={<PasosADM />}>
          <label htmlFor="inv-archivo" style={{ margin: 0 }}>
            Excel de ADM Cloud
          </label>
        </ConInfo>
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
            <b>{articulos.length.toLocaleString("es-DO")} artículos</b> de {ubicacion || articulos[0]?.ubicacion || "la tienda"}
          </div>
        )}
        {listo && articulos.length > 0 && (
          <>
            <label>¿Qué vas a contar?</label>
            <div className="inv-modos" role="group" aria-label="Qué vas a contar">
              {[
                ["todo", "Todo"],
                ["grupos", conCat ? "Por categoría" : "Por grupos"],
                ["buscar", "Buscando"],
              ].map(([k, t]) => (
                <button key={k} type="button" aria-pressed={modo === k} onClick={() => setModo(k)}>
                  {t}
                </button>
              ))}
            </div>
            {modo === "grupos" && (
              <div className="inv-partes">
                <p className="hint-text" style={{ margin: "0 0 6px" }}>
                  {conCat
                    ? "Las categorías vienen del Excel de ADM. Marca las que vas a contar."
                    : "Los grupos salen de la primera palabra de la descripción. Marca los que vas a contar."}
                </p>
                <input
                  type="search"
                  placeholder="Buscar grupo"
                  value={qGrupo}
                  onChange={(e) => setQGrupo(e.target.value)}
                  aria-label="Buscar grupo"
                />
                {(() => {
                  const fil = grupos.filter((g) => !qGrupo.trim() || normalizar(g.nombre).includes(normalizar(qGrupo)));
                  const ver = verTodosGrupos || qGrupo.trim() ? fil : fil.slice(0, 24);
                  return (
                    <>
                      <div className="inv-grupos">
                        {ver.map((g) => (
                          <label key={g.clave} className={gruposSel.has(g.clave) ? "on" : ""}>
                            <input
                              type="checkbox"
                              checked={gruposSel.has(g.clave)}
                              onChange={(e) =>
                                setGruposSel((prev) => {
                                  const n = new Set(prev);
                                  if (e.target.checked) n.add(g.clave);
                                  else n.delete(g.clave);
                                  return n;
                                })
                              }
                            />
                            {g.nombre} <small>{g.cantidad}</small>
                          </label>
                        ))}
                      </div>
                      {!verTodosGrupos && !qGrupo.trim() && fil.length > 24 && (
                        <button type="button" className="inv-link" onClick={() => setVerTodosGrupos(true)}>
                          Ver los {fil.length} grupos
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
            {modo === "buscar" && (
              <div className="inv-partes">
                <p className="hint-text" style={{ margin: "0 0 6px" }}>
                  Escribe algo (por ejemplo "botas mares") y agrega todo lo que sale. Puedes hacer varias búsquedas.
                </p>
                {(() => {
                  const salen = qBuscar.trim() ? articulos.filter((a) => coincide(a, qBuscar)) : [];
                  return (
                    <>
                      <div className="inv-fbuscar">
                        <input
                          type="search"
                          placeholder="Código o descripción"
                          value={qBuscar}
                          onChange={(e) => setQBuscar(e.target.value)}
                          aria-label="Buscar artículos para el inventario"
                        />
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!salen.length}
                          onClick={() => {
                            setBusquedas((b) => [...b.filter((x) => x.q !== qBuscar.trim()), { q: qBuscar.trim(), codigos: salen.map((a) => a.codigo) }]);
                            setQBuscar("");
                          }}
                        >
                          Agregar {salen.length ? `(${salen.length})` : ""}
                        </button>
                      </div>
                      {qBuscar.trim() && (
                        <div className="hint-text" style={{ marginTop: 4 }}>
                          {salen.length
                            ? `${salen.length} artículo${salen.length === 1 ? "" : "s"}: ${salen
                                .slice(0, 3)
                                .map((a) => a.descripcion || a.codigo)
                                .join(" · ")}${salen.length > 3 ? "…" : ""}`
                            : "No sale nada con esa búsqueda."}
                        </div>
                      )}
                      {busquedas.length > 0 && (
                        <div className="inv-chips" style={{ marginTop: 8, flexWrap: "wrap" }}>
                          {busquedas.map((b) => (
                            <button
                              key={b.q}
                              type="button"
                              aria-pressed="true"
                              onClick={() => setBusquedas((x) => x.filter((y) => y.q !== b.q))}
                              aria-label={`Quitar ${b.q}`}
                            >
                              {b.q} ({b.codigos.length}) ×
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
            {modo !== "todo" && (
              <div className="inv-leido">
                Vas a contar <b>{escogidos.length.toLocaleString("es-DO")}</b> artículo{escogidos.length === 1 ? "" : "s"}
              </div>
            )}
            <label htmlFor="inv-nombre">Nombre del inventario</label>
            <input
              id="inv-nombre"
              type="text"
              value={nombre}
              onChange={(e) => {
                setNombreTocado(true);
                setNombre(e.target.value);
              }}
            />
          </>
        )}
        {error && <div className="error-box">{error}</div>}
        {guardando && <div className="hint-text" style={{ marginTop: 10 }}>{guardando}</div>}
        <div className="inv-acciones">
          <button className="btn btn-primary" onClick={abrir} disabled={!listo || !escogidos.length || !!guardando}>
            Abrir inventario{listo && escogidos.length ? ` (${escogidos.length.toLocaleString("es-DO")})` : ""}
          </button>
          <button className="btn btn-secondary" onClick={onCancelar} disabled={!!guardando}>
            Cancelar
          </button>
        </div>
      </div>
    </>
  );
}

function Contar({ yo, items, itemsGrupo, nombreGrupo, filtro, onGrupo, onGuardar, onAgregar, avisar }) {
  const [q, setQ] = useState("");
  const [pest, setPest] = useState("por");
  const [cuantos, setCuantos] = useState(POR_PAGINA);
  const [borr, setBorr] = useState({});
  const [nuevo, setNuevo] = useState(null);
  const [escaneando, setEscaneando] = useState(false);
  // V138: cantidad rara esperando el "¿Seguro?" ({ id, valor, esCodigo }).
  const [duda, setDuda] = useState(null);
  const enfocar = useRef(null);

  // V135: lo que leyó la cámara. Si está en el conteo, lo deja listo para
  // poner la cantidad; si no, ofrece agregarlo.
  function alEscanear(texto) {
    setEscaneando(false);
    try {
      navigator.vibrate?.(80);
    } catch {}
    const leido = String(texto || "").trim();
    const it = buscarPorCodigo(items, leido);
    if (it && !itemsGrupo.some((x) => x.id === it.id)) onGrupo(null);
    if (it) {
      const hecho = it.contado !== null && it.contado !== undefined;
      setQ(it.codigo);
      setPest(hecho ? "hechos" : "por");
      enfocar.current = hecho ? null : it.id;
      avisar(hecho ? `${it.codigo} ya está contado (${cantidad(it.contado)}).` : `Encontrado: ${it.codigo}. Pon la cantidad.`);
    } else {
      setQ(leido);
      setNuevo(leido.toUpperCase());
      avisar(`El código ${leido} no está en este inventario.`);
    }
  }

  useEffect(() => {
    if (!enfocar.current) return;
    const el = document.querySelector(`[data-inv-input="${enfocar.current}"]`);
    if (el) {
      el.focus();
      enfocar.current = null;
    }
  });

  // V136: la lista es la del grupo escogido arriba (o todo).
  const ordenados = useMemo(
    () => [...itemsGrupo].sort((a, b) => normalizar(a.descripcion || a.codigo).localeCompare(normalizar(b.descripcion || b.codigo), "es")),
    [itemsGrupo]
  );
  const hechos = itemsGrupo.filter((it) => it.contado !== null && it.contado !== undefined).length;
  const lista = ordenados.filter(
    (it) => (pest === "por" ? it.contado === null || it.contado === undefined : it.contado !== null && it.contado !== undefined) && coincide(it, q)
  );
  const visibles = lista.slice(0, cuantos);

  useEffect(() => setCuantos(POR_PAGINA), [q, pest, nombreGrupo]);

  async function listo(it, seguro = false) {
    const txt = String(borr[it.id] ?? "").trim();
    if (txt === "" || !/^\d+([.,]\d+)?$/.test(txt)) {
      avisar("Pon la cantidad primero.");
      return;
    }
    const valor = Number(txt.replace(",", "."));
    if (!seguro) {
      const rara = cantidadRara(it, txt, valor);
      if (rara) {
        setDuda({ id: it.id, valor, esCodigo: rara.esCodigo });
        return;
      }
    }
    setDuda(null);
    const ok = await onGuardar(it, valor);
    if (ok) {
      setBorr((b) => ({ ...b, [it.id]: "" }));
      avisar(`${it.codigo}: ${cantidad(valor)}. Pasó a "Contados".`);
    }
  }

  function corregirDuda(it) {
    setDuda(null);
    setBorr((b) => ({ ...b, [it.id]: "" }));
    enfocar.current = it.id;
  }

  async function corregir(it) {
    const ok = await onGuardar(it, null);
    if (ok) avisar(`${it.codigo} volvió a "Por contar".`);
  }

  const sinResultados = q.trim() && !items.some((it) => coincide(it, q));
  const enOtroGrupo = q.trim() && !sinResultados && nombreGrupo && !ordenados.some((it) => coincide(it, q));

  return (
    <>
      <div className="inv-fbuscar">
        <input
          className="inv-buscar"
          type="search"
          placeholder="Buscar por código o descripción"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setNuevo(null);
          }}
          aria-label="Buscar"
        />
        <button type="button" className="inv-escanear" onClick={() => setEscaneando(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M17 8v8" />
          </svg>
          Escanear
        </button>
      </div>
      {escaneando && <Escaner onLeido={alEscanear} onCerrar={() => setEscaneando(false)} />}
      {filtro}
      <div className="inv-progreso">
        <span>
          {nombreGrupo && <b>{nombreGrupo}: </b>}
          <b>{hechos.toLocaleString("es-DO")}</b> de {itemsGrupo.length.toLocaleString("es-DO")} contados
        </span>
        <div className="inv-barra-prog">
          <i style={{ width: `${itemsGrupo.length ? (hechos / itemsGrupo.length) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="inv-pestanas inv-pestanas-chicas" role="tablist">
        <button role="tab" aria-selected={pest === "por"} onClick={() => setPest("por")}>
          Por contar ({(itemsGrupo.length - hechos).toLocaleString("es-DO")})
        </button>
        <button role="tab" aria-selected={pest === "hechos"} onClick={() => setPest("hechos")}>
          Contados ({hechos.toLocaleString("es-DO")})
        </button>
      </div>

      {visibles.map((it) =>
        pest === "por" ? (
          <Fragment key={it.id}>
          <div className="inv-item">
            <div className="inv-item-txt">
              <b>{it.codigo}</b> {it.descripcion}
              <small>ADM: {cantidad(it.existencia)}{it.agregado ? " · No está en el archivo de ADM" : ""}</small>
            </div>
            {!yo.soloVer && (
              <div className="inv-cnt">
                <input
                  data-inv-input={it.id}
                  inputMode="decimal"
                  placeholder="0"
                  value={borr[it.id] ?? ""}
                  onChange={(e) => {
                    setBorr((b) => ({ ...b, [it.id]: e.target.value }));
                    if (duda?.id === it.id) setDuda(null);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && listo(it)}
                  aria-label={`Cuántos hay de ${it.descripcion || it.codigo}`}
                />
                <button onClick={() => listo(it)}>Listo</button>
              </div>
            )}
          </div>
          {duda?.id === it.id && (
            <DudaCantidad
              valor={duda.valor}
              esCodigo={duda.esCodigo}
              adm={it.existencia}
              onSi={() => listo(it, true)}
              onCorregir={() => corregirDuda(it)}
            />
          )}
          </Fragment>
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
      {enOtroGrupo && (
        <button className="inv-agregar" onClick={() => onGrupo(null)}>
          No está en {nombreGrupo}: buscar en todos los grupos
        </button>
      )}
      {!visibles.length && !sinResultados && !enOtroGrupo && (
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

// V135: escanear el código de barras con la cámara del celular. El código de
// barras de las etiquetas es el mismo Código (SKU) de ADM.
function Escaner({ onLeido, onCerrar }) {
  const video = useRef(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let controles = null;
    let vivo = true;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const lector = new BrowserMultiFormatReader();
        controles = await lector.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          video.current,
          (resultado, _err, ctrl) => {
            if (resultado && vivo) {
              vivo = false;
              ctrl.stop();
              onLeido(resultado.getText());
            }
          }
        );
        if (!vivo) controles.stop();
      } catch (e) {
        const n = e?.name || "";
        setError(
          n === "NotAllowedError" || n === "SecurityError"
            ? "El celular no dio permiso para usar la cámara. Actívalo en los ajustes del navegador para esta página."
            : n === "NotFoundError" || n === "OverconstrainedError"
              ? "No se encontró una cámara en este aparato."
              : "No se pudo abrir la cámara. Escribe el código en el buscador."
        );
      }
    })();
    return () => {
      vivo = false;
      try {
        controles?.stop();
      } catch {}
    };
  }, [onLeido]);
  return (
    <div className="inv-escaner" role="dialog" aria-label="Escanear código de barras">
      <video ref={video} playsInline muted />
      <div className="inv-escaner-marco" aria-hidden="true" />
      <div className="inv-escaner-abajo">
        {error ? <div className="inv-escaner-error">{error}</div> : <div>Apunta a la etiqueta del artículo.</div>}
        <button className="btn btn-secondary" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

// V138: "¿Seguro que hay N?" antes de guardar una cantidad rara.
function DudaCantidad({ valor, esCodigo, adm, onSi, onCorregir }) {
  return (
    <div className="inv-duda" role="alertdialog" aria-label="Confirmar la cantidad">
      <b>¿Seguro que hay {cantidad(valor)}?</b>
      <span>
        {esCodigo ? "Ese número es el código del artículo. " : ""}ADM dice {cantidad(adm)}.
      </span>
      <div className="inv-duda-btns">
        <button className="btn btn-primary" onClick={onSi}>
          Sí, hay {cantidad(valor)}
        </button>
        <button className="btn btn-secondary" onClick={onCorregir}>
          Corregir
        </button>
      </div>
    </div>
  );
}

function AgregarItem({ inicial, onAgregar, onCancelar }) {
  const [codigo, setCodigo] = useState(inicial);
  const [descripcion, setDescripcion] = useState("");
  const [valor, setValor] = useState("");
  const [err, setErr] = useState("");
  const [duda, setDuda] = useState(null);
  return (
    <div className="card inv-card">
      <b>Agregar algo que no está en el archivo de ADM</b>
      <label htmlFor="inv-n-cod">Código</label>
      <input id="inv-n-cod" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
      <label htmlFor="inv-n-desc">Descripción (opcional)</label>
      <input id="inv-n-desc" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
      <label htmlFor="inv-n-cant">Cuántos hay</label>
      <input
        id="inv-n-cant"
        inputMode="decimal"
        value={valor}
        onChange={(e) => {
          setValor(e.target.value);
          setDuda(null);
        }}
      />
      {err && <div className="error-box">{err}</div>}
      {duda && (
        <DudaCantidad
          valor={duda.valor}
          esCodigo={duda.esCodigo}
          adm={0}
          onSi={() => {
            setDuda(null);
            onAgregar({ codigo: codigo.trim(), descripcion: descripcion.trim(), valor: duda.valor });
          }}
          onCorregir={() => {
            setDuda(null);
            setValor("");
            document.getElementById("inv-n-cant")?.focus();
          }}
        />
      )}
      <div className="inv-acciones">
        <button
          className="btn btn-primary"
          onClick={() => {
            const c = codigo.trim();
            const v = valor.trim();
            if (!c) return setErr("Pon el código.");
            if (!/^\d+([.,]\d+)?$/.test(v)) return setErr("Pon cuántos hay.");
            setErr("");
            const n = Number(v.replace(",", "."));
            // V138: lo que no está en ADM cuenta como 0 en ADM.
            const rara = cantidadRara({ codigo: c, existencia: 0 }, v, n);
            if (rara) return setDuda({ valor: n, esCodigo: rara.esCodigo });
            onAgregar({ codigo: c, descripcion: descripcion.trim(), valor: n });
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
    .sort((a, b) => Math.abs(b.s.dif || 0) - Math.abs(a.s.dif || 0) || normalizar(a.it.descripcion).localeCompare(normalizar(b.it.descripcion), "es"));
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
            </div>
          )}
        </div>
      ))}
      {lista.length > cuantos && (
        <button className="btn btn-secondary inv-mas" onClick={() => setCuantos((n) => n + POR_PAGINA)}>
          Ver más ({(lista.length - cuantos).toLocaleString("es-DO")})
        </button>
      )}
      {!lista.length && (
        <div className="inv-vacio">{fil === "dif" ? "Sin diferencias: todo lo contado coincide con ADM." : "Nada aquí."}</div>
      )}
      <div className="card inv-card inv-totales">
        <div>
          <span>Contados</span>
          <b>
            {r.contados.toLocaleString("es-DO")} de {r.total.toLocaleString("es-DO")}
          </b>
        </div>
        {/* V137: sin pesos; artículos y unidades. */}
        <div>
          <span>Iguales</span>
          <b>{r.iguales.toLocaleString("es-DO")}</b>
        </div>
        <div>
          <span>Faltan</span>
          <b className="inv-falta">
            {r.faltan.toLocaleString("es-DO")}
            {r.faltan ? <small> ({cantidad(r.unidadesFalta)} unidad{r.unidadesFalta === 1 ? "" : "es"})</small> : null}
          </b>
        </div>
        <div>
          <span>Sobran</span>
          <b className="inv-sobra">
            {r.sobran.toLocaleString("es-DO")}
            {r.sobran ? <small> ({cantidad(r.unidadesSobra)} unidad{r.unidadesSobra === 1 ? "" : "es"})</small> : null}
          </b>
        </div>
        <div>
          <span>Sin contar</span>
          <b>{r.sinContar.toLocaleString("es-DO")}</b>
        </div>
        <small className="hint-text">Lo que nadie contó se queda como dice ADM.</small>
      </div>
    </>
  );
}

function Diferencias({ supabase, yo, conteo, items, itemsTabla, filtro, onCerrar, onBorrar }) {
  const [confirmar, setConfirmar] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const sin = items.filter((it) => it.contado === null || it.contado === undefined).length;
  return (
    <>
      {filtro}
      <TablaDiferencias items={itemsTabla || items} />
      <div className="inv-acciones">
        <button className="btn btn-secondary" onClick={() => bajarExcel(conteo, items)}>
          Descargar inventario realizado (hasta ahora)
        </button>
      </div>
      <ExcelOriginal supabase={supabase} conteo={conteo} />
      {yo.esJefe && !yo.soloVer && (
        <div className="card inv-card">
          {confirmar === "cerrar" ? (
            <>
              <b>¿Cerrar el inventario?</b>
              <p className="hint-text" style={{ margin: "4px 0 0" }}>
                Ya no se va a poder contar más en este inventario.{sin ? ` Faltan ${sin.toLocaleString("es-DO")} por contar: se quedan como dice ADM y no salen en los ajustes.` : ""} Se descarga el inventario realizado para poner los ajustes en ADM.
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
                  Sí, cerrar y descargar
                </button>
                <button className="btn btn-secondary" onClick={() => setConfirmar("")}>
                  No
                </button>
              </div>
            </>
          ) : confirmar === "borrar" ? (
            <>
              <b>¿Borrar este inventario?</b>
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
                Cerrar inventario y descargar inventario realizado
              </button>
              <button className="inv-link-rojo" onClick={() => setConfirmar("borrar")}>
                Borrar este inventario
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// V138 ("que cada inventario guarde también el reporte inicial que uno importa").
async function guardarOriginal(supabase, conteoId, file) {
  if (!file) return false;
  try {
    const ruta = rutaOriginal(conteoId, file.name);
    const { error: e1 } = await supabase.storage
      .from(BUCKET_INVENTARIO)
      .upload(ruta, file, { upsert: false, contentType: file.type || "application/octet-stream" });
    if (e1) return false;
    const { error: e2 } = await supabase.from("inv_conteos").update({ archivo_ruta: ruta }).eq("id", conteoId);
    return !e2;
  } catch {
    return false;
  }
}

function ExcelOriginal({ supabase, conteo }) {
  const [err, setErr] = useState("");
  const [bajando, setBajando] = useState(false);
  async function descargar() {
    setErr("");
    setBajando(true);
    try {
      const { data, error: e } = await supabase.storage
        .from(BUCKET_INVENTARIO)
        .createSignedUrl(conteo.archivo_ruta, 120, { download: conteo.archivo || "original.xlsx" });
      if (e || !data?.signedUrl) throw e || new Error("sin link");
      const a = document.createElement("a");
      a.href = data.signedUrl;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setErr("No se pudo descargar el original. Vuelve a intentar.");
    }
    setBajando(false);
  }
  return (
    <div className="card inv-card inv-original">
      <b>Excel original de ADM</b>
      {conteo.archivo_ruta ? (
        <>
          <small>
            {conteo.archivo || "Archivo de ADM"} · lo subió {conteo.creado_por_nombre || "—"} el {fechaCorta(conteo.creado_en)}
          </small>
          <button className="btn btn-secondary" onClick={descargar} disabled={bajando}>
            {bajando ? "Descargando…" : "Descargar el original"}
          </button>
        </>
      ) : (
        <small>Este inventario se abrió antes de que se guardara el Excel original.</small>
      )}
      {err && <div className="error-box">{err}</div>}
    </div>
  );
}

function DetalleHistorial({ supabase, conteo, onVolver }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!conteo) return;
    traerItems(supabase, conteo.id)
      .then(setItems)
      .catch(() => setErr("No se pudo cargar este inventario."));
  }, [conteo, supabase]);
  if (!conteo) return <div className="inv-vacio">No se encontró ese inventario.</div>;
  return (
    <>
      <button className="back-link inv-volver" onClick={onVolver}>
        ← Regresar
      </button>
      <div className="inv-titulo">
        <b>{conteo.nombre}</b>
        <span>
          Cerrado el {fechaCorta(conteo.cerrado_en)} por {conteo.cerrado_por_nombre || "—"}
        </span>
      </div>
      {err && <div className="error-box">{err}</div>}
      {!items && !err && <LoadingLogo dentro />}
      {items && (
        <>
          <div className="inv-acciones">
            <button className="btn btn-primary" onClick={() => bajarExcel(conteo, items)}>
              Descargar inventario realizado
            </button>
          </div>
          <ExcelOriginal supabase={supabase} conteo={conteo} />
          <TablaDiferencias items={items} />
        </>
      )}
    </>
  );
}
