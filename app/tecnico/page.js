import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import HeaderSimple from "@/components/HeaderSimple";
import { cargarRecordatorios } from "@/lib/recordatorios";
import { tecnicosConCarga } from "@/lib/tecnicos";
import { hoyISO } from "@/lib/fechas";
import { quienEs, accesosDe, primerNombre, enlacesMenu, sufijoComo } from "./datos";
import TecnicoInicio from "./tecnico-client";
import { avisosParaMi } from "@/lib/avisos-fijos-server";
import { cargarManuales } from "@/lib/manuales-server";
import { CAMPOS_DEL_CLIENTE, abiertasDelCliente, textoOtrasDelCliente } from "@/lib/ordenes-cliente";

// V38 -- Menú del técnico: "Mis trabajos" (antes "Lo que te toca"; ver datos.js).
// - Arriba, todo lo que le toca de las dos apps juntas: sus órdenes
//   asignadas (la más vieja primero) y los recordatorios de compresores que
//   le salen a él (vencidos y por vencer).
// - "Esperando al cliente": sus órdenes en Hold.
// - "También puedes": Compresores, Mantenimiento de regulador de la tienda y
//   "Listos hoy" (con "deshacer").
// - V40: sin "Entrar al app completo" para el técnico (ver enlacesMenu).

const DIA_MS = 24 * 60 * 60 * 1000;

function ddmm(iso) {
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "";
}

function textoRecordatorio(it) {
  const r = it.recordatorio;
  if (r.unidad === "horas") {
    const t = it.texto || "";
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  if (it.nunca && r.reinicia !== "hecho") return "Nunca se ha registrado: le toca ya";
  if (it.faltanDias < 0) return `Le tocaba el ${ddmm(it.proxima)}`;
  if (it.faltanDias === 0) return "Le toca hoy";
  if (it.faltanDias === 1) return "Le toca mañana";
  return `Le toca el ${ddmm(it.proxima)} (en ${it.faltanDias} días)`;
}

export default async function TecnicoPage({ searchParams }) {
  const supabase = createClient();
  const { yo, persona, viendoComo } = await quienEs(supabase, searchParams?.como);

  // El Titular o un administrador, sin escoger todavía a quién ver.
  if (!persona) {
    const tecnicos = await tecnicosConCarga(supabase);
    return (
      <div>
        <HeaderSimple nombre={primerNombre(yo.full_name)} sinBarra esTitular={!!yo.es_titular} />
        <div className="page tec" style={{ paddingTop: 16 }}>
          <Link href="/espacio?elegir=1" className="tec-volver">
            ← Volver
          </Link>
          <div className="tec-hola">Menú del técnico</div>
          <div className="tec-sub">Escoge a quién quieres ver. Te sale exactamente lo que le sale a esa persona.</div>
          {tecnicos.length === 0 ? (
            <div className="card">
              <div className="empty">No hay nadie con el rol Técnico.</div>
            </div>
          ) : (
            tecnicos.map((t) => (
              <Link key={t.id} href={`/tecnico?como=${t.id}`} className="tec-plegado" style={{ marginBottom: 10, textDecoration: "none" }}>
                <span>{t.full_name}</span>
                <span style={{ fontSize: 14, color: "var(--texto-suave)" }}>
                  {t.abiertas} orden{t.abiertas === 1 ? "" : "es"} ›
                </span>
              </Link>
            ))
          )}
        </div>
      </div>
    );
  }

  const accesos = accesosDe(persona);
  const hoy = hoyISO();

  const [ordenesRes, piezasRes, rec] = await Promise.all([
    accesos.ordenes
      ? supabase
          .from("ordenes_equipos")
          .select("*")
          .eq("tecnico_asignado_id", persona.id)
          .neq("estado", "Entregado")
          .order("fecha")
          .order("created_at")
      : Promise.resolve({ data: [] }),
    accesos.ordenes
      ? supabase.from("piezas_catalogo").select("id, nombre, codigo, tipos_equipo").eq("activo", true).order("nombre")
      : Promise.resolve({ data: [] }),
    // V63 ("230"): también los de inspección visual, reguladores y otras cosas
    // que le asignaron (los de compresores, solo si tiene compresores).
    cargarRecordatorios(supabase, { usuarioId: persona.id, hoy, todos: true }),
  ]);

  const ordenes = ordenesRes.data || [];

  // No. de serie de cada equipo (el técnico no ve el contacto del cliente:
  // de la orden solo va el nombre, que ya está en la orden misma).
  const idsEquipo = [...new Set(ordenes.map((o) => o.equipo_id).filter(Boolean))];
  const series = {};
  if (idsEquipo.length) {
    const { data: eqs } = await supabase.from("equipos_del_cliente").select("id, serie").in("id", idsEquipo);
    for (const e of eqs || []) series[e.id] = e.serie || null;
  }

  // V50: informes de mantenimiento que se quedaron a medias (se guardan solos).
  const idsSinInforme = ordenes.filter((o) => o.tipo_equipo === "Reguladores" && !o.informe_mantenimiento).map((o) => o.id);
  const aMedias = {};
  if (idsSinInforme.length) {
    const { data: bs } = await supabase.from("informes_borrador").select("orden_id, actualizado_en").in("orden_id", idsSinInforme);
    for (const b of bs || []) aMedias[b.orden_id] = b.actualizado_en;
  }

  // V122 (maqueta V143, "3. ok"): las otras órdenes abiertas del mismo
  // cliente ("Del mismo cliente: 2218 (tanque, en prueba hidrostática) y 2219 (BC)").
  const delCliente = {};
  const idsClientes = [...new Set(ordenes.map((o) => o.cliente_id).filter(Boolean))];
  if (idsClientes.length) {
    const [{ data: abiertas }, { data: ajustesCli }] = await Promise.all([
      supabase.from("ordenes_equipos").select(CAMPOS_DEL_CLIENTE).in("cliente_id", idsClientes).neq("estado", "Entregado"),
      supabase.from("ajustes_app_clientes").select("*").eq("id", true).maybeSingle(),
    ]);
    for (const o of ordenes) {
      const otras = abiertasDelCliente(o, abiertas).filter((x) => x.id !== o.id);
      if (otras.length) delCliente[o.id] = textoOtrasDelCliente(otras, ajustesCli);
    }
  }

  // V51: avisos fijos (solo los que lo escogen a él) y manuales.
  const [avisosFijos, manuales] = await Promise.all([
    avisosParaMi(supabase, { apps: ["interno", "clientes"], persona }),
    cargarManuales(supabase),
  ]);

  const recordatorios = (rec.items || [])
    .filter((it) => it.estado === "vencido" || it.estado === "pronto")
    .filter((it) => accesos.compresores || (it.recordatorio.que && it.recordatorio.que !== "compresor"))
    .map((it) => ({
      key: `${it.recordatorio.id}-${it.compresor?.id || "x"}`,
      recordatorioId: it.recordatorio.id,
      compresorId: it.compresor?.id || null,
      titulo: it.compresor ? `${it.recordatorio.titulo} · Compresor ${it.compresor.codigo}` : it.recordatorio.titulo,
      texto: textoRecordatorio(it),
      estado: it.estado,
      reinicia: it.recordatorio.reinicia,
      // V63: "Hacerlo" lleva a registrar la inspección visual o el mantenimiento.
      url: it.recordatorio.reinicia === "Inspección visual" ? "/equipos/inspeccion-visual/nueva" : it.recordatorio.reinicia === "Mantenimiento de reguladores" ? "/tecnico/regulador" : null,
      ...(it.pendientes ? { titulo: `${it.recordatorio.titulo} (${it.pendientes} pendiente${it.pendientes === 1 ? "" : "s"})` } : {}),
    }));

  const nombre = primerNombre(persona.full_name);

  return (
    <div>
      {/* Sin "Hola" arriba: ya sale grande debajo ("Hola, Dany"). */}
      <HeaderSimple
        nombre=""
        sinBarra
        esTitular={!!yo.es_titular}
        enlaces={enlacesMenu(yo)}
        inicio={`/tecnico${sufijoComo(viendoComo, persona)}`}
        // V54: sin campanita para el técnico (nota 1-nov). Sus avisos fijos
        // le siguen saliendo arriba de su menú.
        campana={null}
      />
      <div className="page tec" style={{ paddingTop: 12 }}>
        {viendoComo && (
          <div className="tec-banner">
            Estás viendo el menú de <b>{persona.full_name}</b>, tal como le sale a él. Lo que hagas aquí queda a tu nombre.{" "}
            <Link href="/tecnico" style={{ fontWeight: 700, color: "var(--azul-claro)" }}>
              Ver otro
            </Link>
          </div>
        )}
        <TecnicoInicio
          nombre={nombre}
          nombreQuienHace={yo.full_name || ""}
          ordenesIniciales={ordenes.map((o) => ({
            ...o,
            serie: o.equipo_id ? series[o.equipo_id] || null : null,
            informe_a_medias: aMedias[o.id] || null,
          }))}
          piezas={piezasRes.data || []}
          recordatorios={recordatorios}
          accesos={accesos}
          hoy={hoy}
          abrirId={searchParams?.abrir || null}
          como={viendoComo ? persona.id : null}
          informeGuardado={searchParams?.informe === "ok"}
          avisosFijos={avisosFijos}
          manuales={manuales}
          delCliente={delCliente}
        />
      </div>
    </div>
  );
}
