"use client";

import { irSinEsperar } from "@/lib/navegar";
import LoadingLogo from "@/components/LoadingLogo";
import FechaHoy from "@/components/FechaHoy";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconGear, IconLogout, IconShuffle, IconHistory, IconEdit } from "@/components/icons";
import { cargarTodo, alquilerAFila, itemAFila, buzoAFila, filaABuzo, nuevoId } from "@/lib/alquiler/datos";
import { moraDe, rd, hoyISO } from "@/lib/alquiler/modelo";
import { Inicio, Lista, Detalle, Nuevo, Retornos, RetornosLista, Equipos, Mas, Bitacora, Precios, Estadisticas, Reporte, ReporteSemana, Clientes, FichaCliente, CorreosAlquiler } from "./Pantallas";

// App Alquiler (migration_82.sql). Mismo esquema que Control Estudiantes:
// un solo componente para todas las pantallas (/alquiler/...), los datos se
// cargan una vez, cada cambio se guarda en Supabase y queda en la bitácora.

const BASE = "/alquiler";

export function rutaDeUrl(path) {
  const p = (path || "").replace(/^\/alquiler\/?/, "").split("/").filter(Boolean);
  if (!p.length) return "inicio";
  if (p[0] === "ver" && p[1]) return `ver:${p[1]}`;
  if (p[0] === "alquiler" && p[1]) return `alquiler:${p[1]}`;
  if (p[0] === "retornos" && p[1]) return `retornos:${p[1]}`;
  if (p[0] === "cliente" && p[1]) return `cliente:${p[1]}`;
  return p[0];
}
export function urlDeRuta(r) {
  const [k, id] = r.split(":");
  if (k === "inicio") return BASE;
  return `${BASE}/${k}${id ? `/${id}` : ""}`;
}

function Topbar({ yo, links, activo, ir }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  useEffect(() => {
    const f = (e) => menuRef.current && !menuRef.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, []);
  async function salir() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }
  return (
    <div className="topbar alq-topbar">
      <div className="topbar-inner">
        <div>
          <a className="topbar-logo-link" href={BASE} onClick={(e) => (e.preventDefault(), ir("inicio"))} aria-label="Ir al inicio">
            {/* V85 (nota del 15-nov, con la foto de la prueba: "utilicemos
                este logo para el app de alquiler") -- el GUS con las franjas
                transparentes, en blanco (el filtro de .alq-topbar): las
                franjas toman el rojo del fondo. */}
            <Image src="/logo-gus-franjas.png" alt="Gus Dive" width={63} height={22} className="topbar-logo" priority />
          </a>
          <div className="topbar-sub">
            Hola, {yo.corto}
            <FechaHoy />
          </div>
        </div>
        <div className="topbar-iconos">
          <div className="gear-wrap" ref={menuRef}>
            <button className="gear-btn" onClick={() => setOpen((o) => !o)} aria-label="Ajustes">
              <IconGear size={18} />
            </button>
            {open && (
              <div className="settings-menu">
                {/* V124 (nota 13-dic, "9. ok. si"): el orden de App Interno. */}
                <div className="settings-menu-who">
                  <b>{yo.nombre}</b>
                  {yo.correo}
                  {yo.rol ? ` · ${yo.rol}` : ""}
                </div>
                <Link href="/mi-perfil?app=alquiler" className="settings-menu-link" onClick={() => setOpen(false)}>
                  <IconEdit size={15} /> Mi Perfil
                </Link>
                {yo.verChangelog && (
                  <Link href="/changelog?desde=alquiler" className="settings-menu-link" onClick={() => setOpen(false)}>
                    <IconHistory size={15} /> Changelog
                  </Link>
                )}
                <hr />
                <Link href="/espacio?elegir=1" className="settings-menu-link" onClick={() => setOpen(false)}>
                  <IconShuffle size={15} /> Cambiar de app
                </Link>
                <button className="settings-menu-link settings-menu-danger" onClick={salir}>
                  <IconLogout size={15} /> Cerrar sesión
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="topbar-appname">ALQUILER</div>
      <nav className="topnav">
        {links.map((l) => (
          <a
            key={l.r}
            href={urlDeRuta(l.r)}
            className={`topnav-link${activo === l.r ? " topnav-link-active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              ir(l.r);
            }}
          >
            {l.t}
          </a>
        ))}
      </nav>
    </div>
  );
}

export default function AlquilerApp({ p, yo }) {
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [db, setDb] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const ruta = rutaDeUrl(pathname);

  const recargar = useCallback(async () => {
    try {
      setDb(await cargarTodo(supabase));
      setError("");
    } catch (e) {
      setError(e.message || String(e));
    }
  }, [supabase]);
  useEffect(() => {
    recargar();
  }, [recargar]);

  // V139: sin esperar al servidor (lib/navegar.js).
  const ir = (r) => irSinEsperar(urlDeRuta(r));
  const avisar = (t) => {
    setToast(t);
    setTimeout(() => setToast(""), 2800);
  };
  const local = (fn) => setDb((d) => fn(d));
  const fallo = (e) => {
    const m = String(e?.message || e);
    avisar(/documento_uq/.test(m) ? "Esa cédula ya está en la base, con otra persona." : /pasaporte_uq/.test(m) ? "Ese pasaporte ya está en la base, con otra persona." : /alq_equipos_codigo_uq|duplicate/.test(m) ? "Ese código ya existe." : `No se pudo guardar: ${m}`);
    recargar();
  };
  const guardar = async (promesa) => {
    const { error: e } = await promesa;
    if (e) throw e;
  };
  const log = async (alquilerId, texto, antes, despues) => {
    const fila = { id: nuevoId(), alquiler_id: alquilerId || null, user_id: yo.id, nombre: yo.corto, texto, antes: antes ?? null, despues: despues ?? null };
    setDb((d) => ({ ...d, bitacora: [{ id: fila.id, alquilerId: fila.alquiler_id, quien: yo.corto, texto, antes, despues, cuando: new Date().toISOString() }, ...d.bitacora] }));
    await supabase.from("alq_bitacora").insert(fila);
  };
  const nombreDe = (buzoId) => db?.buzos.find((b) => b.id === buzoId)?.nombre || "—";

  const ops = {
    // Un alquiler nuevo. `buzoNuevo`: { nombre, doc, pasaporte, cel } si la
    // persona no estaba en la base (es la misma de Buceos y Estudiantes).
    async crearAlquiler(a, buzoNuevo) {
      try {
        let buzoId = a.buzoId;
        if (buzoNuevo) {
          const { data, error: e } = await supabase.from("viajes_buzos").insert(buzoAFila(buzoNuevo)).select("*").single();
          if (e) throw e;
          buzoId = data.id;
          local((d) => ({ ...d, buzos: [...d.buzos, filaABuzo(data)] }));
        }
        const id = nuevoId();
        const { data: fila, error: e1 } = await supabase
          .from("alq_alquileres")
          .insert({ id, ...alquilerAFila({ ...a, buzoId }), creado_por_nombre: yo.corto })
          .select("*")
          .single();
        if (e1) throw e1;
        const items = a.items.map((x) => ({ ...x, id: nuevoId() }));
        await guardar(supabase.from("alq_items").insert(items.map((x) => itemAFila(x, id))));
        const nuevo = { ...a, id, numero: fila.numero, buzoId, creadoPor: yo.corto, creadoEn: fila.creado_en, items: items.map((x) => ({ ...x, alquilerId: id, devueltoEn: null })) };
        local((d) => ({ ...d, alquileres: [nuevo, ...d.alquileres] }));
        const nombre = buzoNuevo ? buzoNuevo.nombre : nombreDe(buzoId);
        await log(id, `Alquiler No. ${fila.numero}: ${nombre}`, null, `${items.map((x) => x.codigo).join(", ")} · ${a.dias === 6 ? "doble" : "normal"} · ${rd(items.reduce((s, x) => s + x.total, 0))}${a.factura ? ` · factura ${a.factura}` : " · sin factura"}`);
        return nuevo;
      } catch (e) {
        fallo(e);
        return null;
      }
    },
    async cambiarAlquiler(a, cambios, texto, antes, despues) {
      const nuevo = { ...a, ...cambios };
      local((d) => ({ ...d, alquileres: d.alquileres.map((x) => (x.id === a.id ? nuevo : x)) }));
      try {
        await guardar(supabase.from("alq_alquileres").update(alquilerAFila(nuevo)).eq("id", a.id));
        await log(a.id, `${texto}: alquiler No. ${a.numero} (${nombreDe(a.buzoId)})`, antes, despues);
      } catch (e) {
        fallo(e);
      }
    },
    // Retornar equipos ("130": todo junto o por equipo; la mora por artículo).
    // `quien`: quién lo trajo, si no fue el cliente.
    // V62 ("233"): `cargos` = { idDeLinea: [{ problema, nombre, monto }] } si
    // algún equipo vino con problemas.
    async retornar(a, ids, quien, cargos = {}) {
      const ahora = new Date().toISOString();
      const hoy = hoyISO();
      const cambios = a.items
        .filter((x) => ids.includes(x.id) && !x.devueltoEn)
        .map((x) => {
          const m = moraDe(x, a, hoy);
          return { ...x, devueltoEn: ahora, devueltoPor: quien || "", recibidoPor: yo.corto, moraDias: m.dias, mora: m.monto, ...(cargos[x.id]?.length ? { cargos: cargos[x.id] } : {}) };
        });
      if (!cambios.length) return 0;
      const items = a.items.map((x) => cambios.find((y) => y.id === x.id) || x);
      local((d) => ({ ...d, alquileres: d.alquileres.map((x) => (x.id === a.id ? { ...a, items } : x)) }));
      try {
        for (const x of cambios) {
          await guardar(
            supabase
              .from("alq_items")
              .update({ devuelto_en: x.devueltoEn, devuelto_por: x.devueltoPor || null, recibido_por: x.recibidoPor, mora_dias: x.moraDias, mora: x.mora, ...(cargos[x.id]?.length ? { cargos: cargos[x.id] } : {}) })
              .eq("id", x.id)
          );
        }
        const mora = cambios.reduce((s, x) => s + x.mora, 0);
        await log(
          a.id,
          `Retorno del alquiler No. ${a.numero} (${nombreDe(a.buzoId)})`,
          cambios.map((x) => x.codigo).join(", "),
          `${quien ? `Lo trajo: ${quien}. ` : ""}${mora ? `Mora: ${rd(mora)}` : "Sin mora"}${
            cambios.some((x) => cargos[x.id]?.length)
              ? `. Vino con problemas: ${cambios
                  .filter((x) => cargos[x.id]?.length)
                  .map((x) => `${x.codigo} ${cargos[x.id].map((c) => `${c.nombre} ${rd(c.monto)}`).join(", ")}`)
                  .join("; ")}`
              : ""
          }`
        );
        return mora;
      } catch (e) {
        fallo(e);
        return null;
      }
    },
    // V61 (nota del 2-nov: "permíteme poder borrar alquileres y editar"):
    // cambiar el cliente, la fecha y si es normal o doble; quitar equipos que
    // no se han devuelto y agregar otros.
    async editarAlquiler(a, cambios, quitar = [], agregar = []) {
      const mult = (cambios.dias || a.dias) / 3;
      const quedan = a.items.filter((x) => !quitar.includes(x.id)).map((x) => (x.devueltoEn ? x : { ...x, total: Number(x.precio || 0) * mult }));
      const nuevos = agregar.map((x) => ({ ...x, id: nuevoId(), alquilerId: a.id, devueltoEn: null, total: Number(x.precio || 0) * mult }));
      const nuevo = { ...a, ...cambios, items: [...quedan, ...nuevos] };
      local((d) => ({ ...d, alquileres: d.alquileres.map((x) => (x.id === a.id ? nuevo : x)) }));
      try {
        await guardar(supabase.from("alq_alquileres").update(alquilerAFila(nuevo)).eq("id", a.id));
        if (quitar.length) await guardar(supabase.from("alq_items").delete().in("id", quitar));
        for (const x of quedan) if (!x.devueltoEn && x.total !== a.items.find((y) => y.id === x.id)?.total) await guardar(supabase.from("alq_items").update({ total: x.total }).eq("id", x.id));
        if (nuevos.length) await guardar(supabase.from("alq_items").insert(nuevos.map((x) => itemAFila(x, a.id))));
        const partes = [];
        if (cambios.buzoId && cambios.buzoId !== a.buzoId) partes.push(`cliente: ${nombreDe(a.buzoId)} → ${nombreDe(cambios.buzoId)}`);
        if (cambios.fecha && cambios.fecha !== a.fecha) partes.push(`fecha: ${a.fecha} → ${cambios.fecha}`);
        if (cambios.dias && cambios.dias !== a.dias) partes.push(cambios.dias === 6 ? "pasó a doble" : "pasó a normal");
        if (quitar.length) partes.push(`quitó ${a.items.filter((x) => quitar.includes(x.id)).map((x) => x.codigo).join(", ")}`);
        if (nuevos.length) partes.push(`agregó ${nuevos.map((x) => x.codigo).join(", ")}`);
        await log(a.id, `Editó el alquiler No. ${a.numero} (${nombreDe(nuevo.buzoId)})`, null, partes.join(" · ") || "sin cambios");
        avisar("Alquiler guardado");
        return true;
      } catch (e) {
        fallo(e);
        return false;
      }
    },
    async borrarAlquiler(a) {
      try {
        const { data, error: e } = await supabase.from("alq_alquileres").delete().eq("id", a.id).select("id");
        if (e) throw e;
        if (!data?.length) {
          avisar("No se pudo borrar: solo el Titular o un administrador puede borrar alquileres (o falta el SQL de la V61).");
          return false;
        }
        local((d) => ({ ...d, alquileres: d.alquileres.filter((x) => x.id !== a.id) }));
        await log(null, `Borró el alquiler No. ${a.numero} (${nombreDe(a.buzoId)})`, `${a.items.map((x) => x.codigo).join(", ")} · ${rd(a.items.reduce((s, x) => s + Number(x.total || 0), 0))}`, null);
        avisar("Alquiler borrado");
        return true;
      } catch (e) {
        fallo(e);
        return false;
      }
    },
    // V61: la pestaña Clientes (editar y borrar).
    async guardarCliente(b, cambios) {
      const nuevo = { ...b, ...cambios };
      try {
        const { data, error: e } = await supabase.from("viajes_buzos").update(buzoAFila(cambios)).eq("id", b.id).select("*");
        if (e) throw e;
        if (!data?.length) {
          avisar("No se pudo guardar: no tienes permiso.");
          return false;
        }
        local((d) => ({ ...d, buzos: d.buzos.map((x) => (x.id === b.id ? nuevo : x)) }));
        await log(null, `Cambió los datos del cliente ${nuevo.nombre}`, [b.nombre, b.doc, b.cel].filter(Boolean).join(" · "), [nuevo.nombre, nuevo.doc, nuevo.cel].filter(Boolean).join(" · "));
        avisar("Cliente guardado");
        return true;
      } catch (e) {
        fallo(e);
        return false;
      }
    },
    async borrarCliente(b) {
      try {
        const { data, error: e } = await supabase.from("viajes_buzos").delete().eq("id", b.id).select("id");
        if (e) {
          if (/foreign key|violates/i.test(e.message || "")) {
            avisar("No se puede borrar: esta persona tiene alquileres, buceos o cursos.");
            return false;
          }
          throw e;
        }
        if (!data?.length) {
          avisar("No se pudo borrar: solo el Titular puede borrar clientes (o falta el SQL de la V61).");
          return false;
        }
        local((d) => ({ ...d, buzos: d.buzos.filter((x) => x.id !== b.id) }));
        await log(null, `Borró el cliente ${b.nombre}`, [b.doc, b.cel].filter(Boolean).join(" · ") || null, null);
        avisar("Cliente borrado");
        return true;
      } catch (e) {
        fallo(e);
        return false;
      }
    },
    // V62 ("233"): la lista de problemas con precio (migration_90).
    async guardarProblema(x, esNuevo) {
      const antes = db.problemas.find((y) => y.id === x.id);
      local((d) => ({ ...d, problemas: esNuevo ? [...d.problemas, x] : d.problemas.map((y) => (y.id === x.id ? x : y)) }));
      try {
        await guardar(supabase.from("alq_problemas").upsert({ id: x.id, nombre: x.nombre, tipo: x.tipo || null, precio: x.precio, activo: x.activo !== false, orden: x.orden || 0, actualizado_en: new Date().toISOString() }));
        await log(
          null,
          esNuevo ? `Cargo por problema nuevo: ${x.nombre}` : x.activo === false ? `Quitó un cargo por problema: ${x.nombre}` : `Cargo por problema: ${x.nombre}`,
          antes ? `${antes.nombre} · ${antes.precio == null ? "sin precio" : rd(antes.precio)}` : null,
          `${x.nombre} · ${x.precio == null ? "sin precio" : rd(x.precio)}`
        );
        avisar("Guardado");
      } catch (e) {
        fallo(e);
      }
    },
    // V58: precios por tipo (migration_83).
    async guardarPrecioTipo(tipo, precio) {
      const antes = db.preciosTipo[tipo];
      local((d) => ({ ...d, preciosTipo: { ...d.preciosTipo, [tipo]: precio } }));
      try {
        await guardar(supabase.from("alq_precios_tipo").upsert({ tipo, precio, actualizado_en: new Date().toISOString() }));
        await log(null, `Precio por tipo: ${tipo}`, antes == null ? "sin precio" : rd(antes), precio == null ? "sin precio" : rd(precio));
        avisar("Precio guardado");
      } catch (e) {
        fallo(e);
      }
    },
    // "Usar este precio en todos": se les quita el precio propio.
    async usarPrecioTipo(tipo, equipos) {
      try {
        for (const fuente of ["tanques", "reguladores", "otros"]) {
          const ids = equipos.filter((e) => e.fuente === fuente).map((e) => e.id);
          if (!ids.length) continue;
          const tabla = fuente === "tanques" ? "tanques_alquiler" : fuente === "reguladores" ? "reguladores_alquiler" : "alq_equipos";
          await guardar(supabase.from(tabla).update(fuente === "otros" ? { precio: null } : { precio_alquiler: null }).in("id", ids));
        }
        local((d) => ({ ...d, equipos: d.equipos.map((e) => (equipos.some((x) => x.id === e.id && x.fuente === e.fuente) ? { ...e, precio: null } : e)) }));
        await log(null, `Usar el precio del tipo ${tipo} en todos`, equipos.map((e) => `${e.codigo} ${rd(e.precio)}`).join(", "), `Precio del tipo: ${rd(db.preciosTipo[tipo])}`);
        avisar("Listo");
      } catch (e) {
        fallo(e);
      }
    },
    async guardarEquipo(eq, esNuevo, antes) {
      const tabla = eq.fuente === "tanques" ? "tanques_alquiler" : eq.fuente === "reguladores" ? "reguladores_alquiler" : "alq_equipos";
      const fila =
        tabla === "alq_equipos"
          ? { tipo: eq.tipo, codigo: eq.codigo, descripcion: eq.descripcion || null, precio: eq.precio, activo: eq.activo !== false, actualizado_en: new Date().toISOString() }
          : { codigo: eq.codigo, descripcion: eq.descripcion || null, precio_alquiler: eq.precio, activo: eq.activo !== false };
      try {
        if (esNuevo) {
          const { data, error: e } = await supabase.from(tabla).insert(fila).select("id").single();
          if (e) throw e;
          eq = { ...eq, id: data.id };
          local((d) => ({ ...d, equipos: [...d.equipos, eq] }));
        } else {
          const { data, error: e } = await supabase.from(tabla).update(fila).eq("id", eq.id).select("id");
          if (e) throw e;
          if (!data?.length) {
            avisar("No se pudo guardar: no tienes permiso para cambiar equipos.");
            return false;
          }
          local((d) => ({ ...d, equipos: eq.activo === false ? d.equipos.filter((x) => x.id !== eq.id) : d.equipos.map((x) => (x.id === eq.id ? eq : x)) }));
        }
        await log(
          null,
          `${esNuevo ? "Agregó el equipo" : eq.activo === false ? "Quitó el equipo" : "Cambió el equipo"} ${eq.codigo}`,
          antes ? `${antes.descripcion || "—"} · ${antes.precio == null ? "sin precio" : rd(antes.precio)}` : null,
          `${eq.descripcion || "—"} · ${eq.precio == null ? "sin precio" : rd(eq.precio)}`
        );
        return true;
      } catch (e) {
        fallo(e);
        return false;
      }
    },
  };

  if (error) {
    return (
      <div className="alq-app">
        <div className="page" style={{ paddingTop: 30 }}>
          <div className="aviso-box">No se pudo cargar Alquiler: {error}</div>
        </div>
      </div>
    );
  }
  // V84: la pantalla de carga roja (la de la V69) hasta que llegan los datos.
  if (!db) {
    return <LoadingLogo fondo="#cd392a" blanco src="/logo-gus-franjas.png" />;
  }

  // "127": Inicio, Alquiler (con Nuevo alquiler adentro), Retornos, Equipos y Más.
  const links = [
    { r: "inicio", t: "Inicio" },
    { r: "alquiler", t: "Alquiler" },
    { r: "retornos", t: "Retornos" },
    { r: "equipos", t: "Equipos" },
    // V61 (nota del 2-nov): "agrega una pestaña de clientes arriba entre equipos y más".
    { r: "clientes", t: "Clientes" },
    { r: "mas", t: "Más" },
  ];
  const [k, id] = ruta.split(":");
  const q = { db, p, yo, ops, ir, avisar };
  let cuerpo;
  if (db.falta) cuerpo = <div className="aviso-box">Falta correr en Supabase el SQL de la V57 (todo_v57_una_sola_vez.sql) para usar Alquiler.</div>;
  else if (k === "inicio") cuerpo = <Inicio {...q} />;
  else if (k === "alquiler") cuerpo = <Lista {...q} filtroInicial={id} />;
  else if (k === "ver") cuerpo = <Detalle {...q} id={id} />;
  else if (k === "nuevo") cuerpo = p.soloVer ? <Inicio {...q} /> : <Nuevo {...q} />;
  // V61: "Retornos" muestra los últimos retornos y un buscador; el botón
  // "Registrar retorno" (o "Marcar retorno" en un alquiler) abre el retorno.
  else if (k === "retornos") cuerpo = id && !p.soloVer ? <Retornos {...q} id={id === "nuevo" ? null : id} /> : <RetornosLista {...q} />;
  else if (k === "clientes") cuerpo = <Clientes {...q} />;
  else if (k === "cliente") cuerpo = <FichaCliente {...q} id={id} />;
  else if (k === "equipos") cuerpo = <Equipos {...q} />;
  else if (k === "mas") cuerpo = <Mas {...q} />;
  else if (k === "bitacora") cuerpo = <Bitacora {...q} />;
  else if (k === "precios") cuerpo = <Precios {...q} />;
  else if (k === "estadisticas") cuerpo = <Estadisticas {...q} />;
  else if (k === "reporte") cuerpo = <Reporte {...q} />;
  else if (k === "semana") cuerpo = <ReporteSemana {...q} />;
  else if (k === "correos") cuerpo = yo.esTitular ? <CorreosAlquiler {...q} /> : <Inicio {...q} />;
  else cuerpo = <Inicio {...q} />;
  const activo = ["ver", "nuevo"].includes(k) ? "alquiler" : k === "cliente" ? "clientes" : ["bitacora", "precios", "estadisticas", "reporte", "semana", "correos"].includes(k) ? "mas" : k;

  return (
    <div className="alq-app">
      <Topbar yo={yo} links={links} activo={activo} ir={ir} />
      <div className="page" style={{ paddingTop: 18 }}>
        {cuerpo}
      </div>
      {toast && <div className="vj-toast">{toast}</div>}
    </div>
  );
}
