import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, tieneAcceso, esOperativo, esRolEquipos } from "@/lib/roles";
import { seccionesVisibles } from "@/lib/nav";
import { obtenerPendientesInterno } from "@/lib/notificaciones";
import AppHeader from "@/components/AppHeader";
import { IconPackage, IconTank, IconAlert, IconLock, IconGear, IconCompressor, IconEye, IconSend, IconRefresh, IconClipboard, IconCheck } from "@/components/icons";
import InicioOperativo from "./operativo";
import AvisosFijos from "@/components/AvisosFijos";
import { avisosParaMi } from "@/lib/avisos-fijos-server";

const ETIQUETAS_PERIODO = {
  semana: "esta semana",
  mes: "este mes",
  anio: "este año",
};

export default async function DashboardPage({ searchParams }) {
  const supabase = createClient();
  const { profile } = await getProfileYUser(supabase);
  // Acceso a App Interno (26-sep-2026, pedido explícito: nueva pantalla
  // "Accesos a apps" desde /espacio -- "quien no tenga el acceso pues
  // que no le salga el boton del app"). /dashboard nunca había tenido un
  // gate propio -- se agrega aquí, en la entrada de la app, y no con
  // requirePermiso (que manda de vuelta a /dashboard, un loop) sino con
  // este redirect a /espacio. migration_28.sql le puso este permiso en
  // true a todos los perfiles ya existentes, así que nadie que ya
  // estuviera usando App Interno se queda afuera de golpe.
  if (!tieneAcceso(profile, "acceso_app_interno")) {
    redirect("/espacio");
  }
  // Rol Operativo (V30, pedido explícito: "En inicio reestructúralo
  // completo y hazlo dedicado para ese rol... solo tendrá una ventana"):
  // su Inicio es otra pantalla, la única que tiene.
  if (esOperativo(profile)) {
    return <InicioOperativo profile={profile} />;
  }
  // V34: rol con Pantalla de inicio "Equipos (para rol técnico)": su Inicio
  // es Equipos.
  if (esRolEquipos(profile)) {
    redirect("/equipos");
  }

  // V30 (pedido explícito: "si alguien no tiene permiso de registrar
  // salida ni tanque, que no aparezcan esos botones en inicio. Y si
  // alguien solo tiene 1 permiso, que solo salga ese, centralizado"):
  // botones, números, "Artículos más sacados" y la actividad reciente
  // salen según lo que cada quien puede ver.
  const puedeSalidas = tieneAcceso(profile, "registrar_salida");
  const puedeRegistrarLlenado = tieneAcceso(profile, "registrar_llenado");
  const puedeVerLlenados = puedeRegistrarLlenado || tieneAcceso(profile, "facturacion");
  const puedeVerTodoMovimientos = tieneAcceso(profile, "movimientos");
  // V49 (nota: "Registré un mantenimiento de reg y no aparece en actividad
  // reciente"): la actividad reciente trae lo mismo que Movimientos.
  const puedeVerMantenimientos = tieneAcceso(profile, "registrar_mantenimiento");
  const puedeVerInspecciones = tieneAcceso(profile, "registrar_inspeccion");
  // V52 ("5. ok. incluye también algún trabajo que se le haga al
  // compresor"): los mantenimientos e inspecciones de compresores.
  const puedeVerCompresores = tieneAcceso(profile, "compresores");
  // V98 ("necesito que en la actividad reciente aparezcan todos los movimientos
  // posibles: salidas, llenados, envío de tanques a PH, retorno de tanque de PH,
  // etc."): también las pruebas hidrostáticas (envío y regreso), las
  // solicitudes al almacén (pedidas y recibidas) y los recordatorios hechos.
  const puedeVerHidro = tieneAcceso(profile, "registrar_hidrostatica");
  const puedeVerSolicitudes = tieneAcceso(profile, "solicitudes_almacen");
  // Sin ninguna sección habilitada (solo "Inicio" en el menú de arriba):
  // en vez de una pantalla vacía, un aviso.
  const sinSecciones =
    seccionesVisibles({ esTitular: !!profile?.es_titular, permisos: profile?.permisos || {} }).length <= 1;

  // "Ver movimientos" (destino de las tarjetas de "Artículos más sacados")
  // es solo para Titular/Administrador — mismo gate que en Catálogo.
  const puedeVerMovimientos = !!(profile?.is_admin || profile?.es_titular);
  const puedeFacturar = tieneAcceso(profile, "facturacion");

  const periodoParam = searchParams?.periodo;
  const periodo = periodoParam === "mes" || periodoParam === "anio" ? periodoParam : "semana";

  const desde = new Date();
  if (periodo === "anio") desde.setDate(desde.getDate() - 365);
  else if (periodo === "mes") desde.setDate(desde.getDate() - 30);
  else desde.setDate(desde.getDate() - 7);

  const sinError = (r) => (r && !r.error ? r : { data: [] });
  const [salidasRes, tanquesRes, ultimasSalidas, ultimosTanques, pendientes, ultimosMant, ultimasInsp, ultimosComp, ultimosEnvios, ultimasPruebas, ultimasSolicitudes, ultimosRecibidos, ultimosRecHechos] =
    await Promise.all([
      puedeSalidas
        ? supabase
            .from("salidas")
            .select("articulo, articulo_id, cantidad")
            .gte("created_at", desde.toISOString())
            .limit(1000)
        : Promise.resolve({ data: [] }),
      puedeVerLlenados
        ? supabase
            .from("llenados_tanques")
            .select("cantidad")
            .gte("created_at", desde.toISOString())
            .limit(1000)
        : Promise.resolve({ data: [] }),
      puedeSalidas ? supabase.from("salidas_con_nombre").select("*").limit(8) : Promise.resolve({ data: [] }),
      puedeVerLlenados ? supabase.from("llenados_con_nombre").select("*").limit(8) : Promise.resolve({ data: [] }),
      // Notificaciones operativas (pendiente por facturar, inspecciones/
      // mantenimientos vencidos): sin importar el periodo (semana/mes/
      // año) del dashboard -- son alertas del momento, no estadísticas del
      // periodo. Lógica compartida con /espacio en lib/notificaciones.js.
      obtenerPendientesInterno(supabase, profile),
      puedeVerMantenimientos
        ? supabase.from("mantenimientos_con_nombre").select("*").order("created_at", { ascending: false }).limit(8).then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      puedeVerInspecciones
        ? supabase.from("inspecciones_con_nombre").select("*").order("created_at", { ascending: false }).limit(8).then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      puedeVerCompresores
        ? supabase.from("mantenimientos_compresores_con_nombre").select("*").order("created_at", { ascending: false }).limit(8).then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      puedeVerHidro
        ? supabase.from("envios_hidrostatica").select("id, created_at, tanque_codigo_snapshot, nombre_usuario_snapshot, nota").order("created_at", { ascending: false }).limit(30).then(sinError, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      puedeVerHidro
        ? supabase.from("pruebas_hidrostaticas_con_nombre").select("*").order("created_at", { ascending: false }).limit(30).then(sinError, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      puedeVerSolicitudes
        ? supabase.from("solicitudes_almacen").select("id, folio, created_at, nombre_usuario_snapshot, nota, items:solicitudes_almacen_items(id)").order("created_at", { ascending: false }).limit(8).then(sinError, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      puedeVerSolicitudes
        ? supabase.from("solicitudes_almacen_items").select("id, codigo_snapshot, descripcion_snapshot, cantidad, recibido_at, recibido_por_nombre, solicitud:solicitudes_almacen(folio)").not("recibido_at", "is", null).order("recibido_at", { ascending: false }).limit(8).then(sinError, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      puedeVerCompresores
        ? supabase.from("recordatorios_hechos").select("id, hecho_en, nombre_usuario, recordatorio:recordatorios_compresores(titulo), compresor:compresores(*)").order("hecho_en", { ascending: false }).limit(8).then(sinError, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
    ]);

  // Las pruebas que vienen de un envío son el regreso del tanque.
  const idsPruebas = (ultimasPruebas.data || []).map((x) => x.id);
  const { data: enviosConPrueba } = idsPruebas.length
    ? await supabase.from("envios_hidrostatica").select("prueba_id").in("prueba_id", idsPruebas).then(sinError, () => ({ data: [] }))
    : { data: [] };
  const conEnvio = new Set((enviosConPrueba || []).map((x) => x.prueba_id));
  // Varios tanques enviados (o regresados) juntos salen en una sola línea.
  const agrupar = (filas, quien, crear) => {
    const grupos = new Map();
    for (const f of filas) {
      const k = `${quien(f) || ""}|${String(f.created_at).slice(0, 16)}`;
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(f);
    }
    return [...grupos.values()].map(crear);
  };

  const totalSalidas = (salidasRes.data || []).length;
  const totalTanques = (tanquesRes.data || []).reduce(
    (acc, r) => acc + Number(r.cantidad),
    0
  );
  const totalPendientesFacturar = pendientes.pendientesFacturar;
  const { tanquesVencidos, reguladoresVencidos, hidroVencidas, hidroPorVencer, recordatoriosVencidos, recordatoriosPronto } =
    pendientes;

  const topArticulos = calcularTopArticulos(salidasRes.data || []).slice(0, 3);

  const actividad = [
    ...(ultimasSalidas.data || []).map((s) => ({
      tipo: "salida",
      id: s.id,
      created_at: s.created_at,
      full_name: s.full_name,
      titulo: s.articulo,
      cantidad: s.cantidad,
      detalle: s.motivo,
    })),
    ...(ultimosTanques.data || []).map((t) => ({
      tipo: "tanque",
      id: t.id,
      created_at: t.created_at,
      full_name: t.full_name,
      titulo: "Llenado de tanque",
      gas: t.tipo_gas || "Aire",
      cantidad: t.cantidad,
      detalle: t.nota,
    })),
    ...(ultimosMant.data || []).map((m) => ({
      tipo: "mantenimiento",
      id: m.id,
      created_at: m.created_at,
      full_name: m.full_name,
      titulo: "Mantenimiento de regulador",
      folio: m.folio,
      cantidad: m.regulador_codigo_snapshot,
      detalle: m.detalle,
    })),
    ...(ultimasInsp.data || []).map((i) => ({
      tipo: "inspeccion",
      id: i.id,
      created_at: i.created_at,
      full_name: i.full_name,
      titulo: "Inspección visual",
      folio: i.folio,
      resultado: i.resultado,
      cantidad: i.tanque_codigo_snapshot,
      detalle: i.nota,
    })),
    ...(ultimosComp.data || []).map((m) => ({
      tipo: "compresor",
      id: m.id,
      created_at: m.created_at,
      full_name: m.full_name || m.nombre_usuario_snapshot,
      titulo: `${m.tipo_mantenimiento || "Mantenimiento"} de compresor`,
      folio: m.folio,
      cantidad: m.compresor_codigo_snapshot,
      detalle: m.notas || m.proceso_piezas,
    })),
    ...agrupar(ultimosEnvios.data || [], (e) => e.nombre_usuario_snapshot, (g) => ({
      tipo: "envio_ph",
      id: g[0].id,
      created_at: g[0].created_at,
      full_name: g[0].nombre_usuario_snapshot,
      titulo: "Envío a prueba hidrostática",
      cantidad: g.length === 1 ? g[0].tanque_codigo_snapshot : `${g.length} tanques`,
      detalle: [g.length > 1 ? g.map((e) => e.tanque_codigo_snapshot).filter(Boolean).join(", ") : "", g[0].nota].filter(Boolean).join(" · "),
    })),
    ...agrupar(ultimasPruebas.data || [], (p) => p.full_name || p.nombre_usuario_snapshot, (g) => ({
      tipo: "regreso_ph",
      id: g[0].id,
      created_at: g[0].created_at,
      full_name: g[0].full_name || g[0].nombre_usuario_snapshot,
      titulo: conEnvio.has(g[0].id) ? "Regreso de prueba hidrostática" : "Prueba hidrostática",
      resultado: g.every((p) => p.resultado === g[0].resultado) ? g[0].resultado : null,
      folio: g.length === 1 ? g[0].folio : null,
      cantidad: g.length === 1 ? g[0].tanque_codigo_snapshot : `${g.length} tanques`,
      detalle: [g.length > 1 ? g.map((p) => `${p.tanque_codigo_snapshot || ""}${p.resultado === "Rechazado" ? " (rechazado)" : ""}`).filter((x) => x.trim()).join(", ") : "", g.length === 1 ? g[0].nota : ""].filter(Boolean).join(" · "),
    })),
    ...(ultimasSolicitudes.data || []).map((x) => ({
      tipo: "solicitud",
      id: x.id,
      created_at: x.created_at,
      full_name: x.nombre_usuario_snapshot,
      titulo: "Solicitud al almacén",
      folio: x.folio,
      cantidad: `${(x.items || []).length} artículo${(x.items || []).length === 1 ? "" : "s"}`,
      detalle: x.nota,
    })),
    ...(ultimosRecibidos.data || []).map((x) => ({
      tipo: "recibido",
      id: x.id,
      created_at: x.recibido_at,
      full_name: x.recibido_por_nombre,
      titulo: `Recibido del almacén: ${x.codigo_snapshot}`,
      folio: x.solicitud?.folio ?? null,
      cantidad: x.cantidad,
      detalle: x.descripcion_snapshot,
    })),
    ...(ultimosRecHechos.data || []).map((x) => ({
      tipo: "recordatorio",
      id: x.id,
      created_at: x.hecho_en,
      full_name: x.nombre_usuario,
      titulo: `Recordatorio hecho: ${x.recordatorio?.titulo || "compresor"}`,
      cantidad: x.compresor?.codigo || x.compresor?.nombre || "",
    })),
  ]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 10);

  // V51: avisos fijos de App Interno.
  const avisosFijos = await avisosParaMi(supabase, { apps: ["interno"], persona: profile });

  return (
    <div>
      <AppHeader />

      <div className="page">
        <AvisosFijos avisos={avisosFijos} />
        {sinSecciones && (
          <div className="card" style={{ textAlign: "center", padding: "28px 18px" }}>
            <div style={{ color: "var(--texto-suave)", marginBottom: 8 }}>
              <IconLock size={26} />
            </div>
            <div style={{ fontWeight: 700, color: "var(--azul-texto)", marginBottom: 4 }}>
              Todavía no tienes secciones habilitadas
            </div>
            <div className="hint-text" style={{ marginTop: 0 }}>
              Pídele al Titular que te dé acceso a lo que vas a usar.
            </div>
          </div>
        )}

        {(puedeSalidas || puedeVerLlenados) && (
        <div className="period-toggle">
          {["semana", "mes", "anio"].map((p) => (
            <Link
              key={p}
              href={`/dashboard?periodo=${p}`}
              className={"period-btn" + (periodo === p ? " period-btn-active" : "")}
            >
              {p === "semana" ? "Semana" : p === "mes" ? "Mes" : "Año"}
            </Link>
          ))}
        </div>
        )}

        {puedeFacturar && totalPendientesFacturar > 0 && (
          <Link
            href="/tanques"
            className="error-box"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
          >
            <IconAlert size={18} />
            {totalPendientesFacturar} llenado{totalPendientesFacturar === 1 ? "" : "s"} pendiente
            {totalPendientesFacturar === 1 ? "" : "s"} por facturar
          </Link>
        )}

        {tanquesVencidos > 0 && (
          <Link
            href="/equipos/inspeccion-visual"
            className="error-box"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
          >
            <IconAlert size={18} />
            {tanquesVencidos} tanque{tanquesVencidos === 1 ? "" : "s"} con inspección vencida
          </Link>
        )}

        {/* V37: recordatorios de compresores (los que le salen a esta persona). */}
        {recordatoriosVencidos > 0 && (
          <Link
            href="/equipos/compresores"
            className="error-box"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
          >
            <IconAlert size={18} />
            {recordatoriosVencidos} recordatorio{recordatoriosVencidos === 1 ? "" : "s"} de compresores vencido
            {recordatoriosVencidos === 1 ? "" : "s"}
          </Link>
        )}
        {recordatoriosPronto > 0 && (
          <Link
            href="/equipos/compresores"
            className="aviso-box"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
          >
            <IconAlert size={18} />
            {recordatoriosPronto} recordatorio{recordatoriosPronto === 1 ? "" : "s"} de compresores por vencer
          </Link>
        )}

        {reguladoresVencidos > 0 && (
          <Link
            href="/equipos/mantenimiento-reguladores"
            className="error-box"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
          >
            <IconAlert size={18} />
            {reguladoresVencidos} regulador{reguladoresVencidos === 1 ? "" : "es"} con mantenimiento
            vencido
          </Link>
        )}

        {hidroVencidas > 0 && (
          <Link
            href="/equipos/pruebas-hidrostaticas"
            className="error-box"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
          >
            <IconAlert size={18} />
            {hidroVencidas} tanque{hidroVencidas === 1 ? "" : "s"} con prueba hidrostática vencida
          </Link>
        )}

        {/* Aviso con 2 meses de anticipación (V29, pedido explícito) -- en
            ámbar, para distinguirlo de lo que ya está vencido (rojo). */}
        {hidroPorVencer > 0 && (
          <Link
            href="/equipos/pruebas-hidrostaticas"
            className="aviso-box"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
          >
            <IconAlert size={18} />
            {hidroPorVencer} tanque{hidroPorVencer === 1 ? "" : "s"} con prueba hidrostática por vencer (2 meses o
            menos)
          </Link>
        )}

        {(puedeSalidas || puedeVerLlenados) && (
          <div
            className="stat-row"
            style={puedeSalidas && puedeVerLlenados ? undefined : { gridTemplateColumns: "1fr" }}
          >
            {puedeSalidas && (
              <div className="stat-card">
                <div className="stat-value">{totalSalidas}</div>
                <div className="stat-label">Salidas {ETIQUETAS_PERIODO[periodo]}</div>
              </div>
            )}
            {puedeVerLlenados && (
              <div className="stat-card">
                <div className="stat-value">{totalTanques}</div>
                <div className="stat-label">Tanques llenados {ETIQUETAS_PERIODO[periodo]}</div>
              </div>
            )}
          </div>
        )}

        {/* Un solo botón: centrado, del mismo ancho que cuando son dos. */}
        {(puedeSalidas || puedeRegistrarLlenado) && (
          <div
            className="grid-actions"
            style={
              puedeSalidas && puedeRegistrarLlenado
                ? undefined
                : { gridTemplateColumns: "minmax(0, calc(50% - 6px))", justifyContent: "center" }
            }
          >
            {puedeSalidas && (
              <Link href="/salidas/nueva" className="action-card action-card-oscura">
                <IconPackage size={26} />
                Registrar salida de pieza
              </Link>
            )}
            {puedeRegistrarLlenado && (
              <Link href="/tanques/nuevo" className="action-card action-card-oscura">
                <IconTank size={26} />
                Registrar llenado de tanque
              </Link>
            )}
          </div>
        )}

        {topArticulos.length > 0 && (
          <>
            <div className="section-title">Artículos más sacados</div>
            <div className="card">
              {topArticulos.map((a) => {
                const contenido = (
                  <div className="list-item-top">
                    <span className="list-item-title">{a.nombre}</span>
                    <span className="list-item-qty">{a.total}</span>
                  </div>
                );
                // Solo Titular/Administrador pueden entrar a "Ver
                // movimientos" — para el resto la tarjeta se ve atenuada
                // y no es clickeable (no basta con confiar en el gate del
                // servidor en /catalogo/[id]/movimientos).
                if (puedeVerMovimientos && a.articuloId) {
                  return (
                    <Link
                      href={`/catalogo/${a.articuloId}/movimientos`}
                      className="list-item"
                      key={a.nombre}
                      style={{ display: "block" }}
                    >
                      {contenido}
                    </Link>
                  );
                }
                return (
                  <div className="list-item" key={a.nombre} style={{ opacity: 0.55 }}>
                    {contenido}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {(puedeSalidas || puedeVerLlenados || puedeVerMantenimientos || puedeVerInspecciones || puedeVerCompresores || puedeVerHidro || puedeVerSolicitudes) && (
        <>
        <div className="section-title">
          Actividad reciente
          {puedeVerTodoMovimientos && <Link href="/movimientos">Ver todo</Link>}
        </div>
        <div className="card">
          {actividad.length > 0 ? (
            actividad.map((a) => (
              <div className="list-item" key={a.tipo + a.id}>
                <div className="list-item-top">
                  <span className="list-item-title">
                    {a.tipo === "salida" ? (
                      <IconPackage size={14} />
                    ) : a.tipo === "mantenimiento" ? (
                      <IconGear size={14} />
                    ) : a.tipo === "inspeccion" ? (
                      <IconEye size={14} />
                    ) : a.tipo === "compresor" ? (
                      <IconCompressor size={14} />
                    ) : a.tipo === "envio_ph" ? (
                      <IconSend size={14} />
                    ) : a.tipo === "regreso_ph" ? (
                      <IconRefresh size={14} />
                    ) : a.tipo === "solicitud" || a.tipo === "recibido" ? (
                      <IconClipboard size={14} />
                    ) : a.tipo === "recordatorio" ? (
                      <IconCheck size={14} />
                    ) : (
                      <IconTank size={14} />
                    )}{" "}
                    {a.titulo}
                    {a.resultado && <span className={a.resultado === "Aprobado" ? "badge badge-verde" : "badge badge-rojo"}>{a.resultado}</span>}
                    {/* V40: el gas del llenado, con la misma etiqueta de la
                        lista de llenados (Nitrox en verde suave). */}
                    {a.gas && <span className={a.gas === "Nitrox" ? "badge badge-nitrox" : "badge"}>{a.gas}</span>}
                  </span>
                  <span className="list-item-qty">
                    {a.tipo === "tanque" ? `${a.cantidad} tanque(s)` : a.cantidad}
                  </span>
                </div>
                <div className="list-item-meta">
                  {a.full_name} · {formatFecha(a.created_at)}
                  {a.folio != null && <span className="folio-fin"> · #{a.folio}</span>}
                </div>
                {a.detalle && <div className="list-item-note">{a.detalle}</div>}
              </div>
            ))
          ) : (
            <div className="empty">Aún no hay actividad registrada.</div>
          )}
        </div>
        </>
        )}
      </div>
    </div>
  );
}

function calcularTopArticulos(salidas) {
  const totales = new Map();
  for (const s of salidas) {
    const clave = s.articulo;
    const actual = totales.get(clave) || { nombre: s.articulo, articuloId: s.articulo_id, total: 0 };
    actual.total += Number(s.cantidad);
    totales.set(clave, actual);
  }
  return Array.from(totales.values()).sort((a, b) => b.total - a.total);
}

function formatFecha(iso) {
  return new Date(iso).toLocaleString("es-DO", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}
