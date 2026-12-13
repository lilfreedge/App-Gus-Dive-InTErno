import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermiso, tieneAcceso, esTecnico } from "@/lib/roles";
import InicioTecnico from "./inicio-tecnico";
import AppHeaderClientes from "@/components/AppHeaderClientes";
import NavArrowsClientesServer from "@/components/NavArrowsClientesServer";
import { holdActivo } from "@/lib/holds";
import { requiereVerificacion } from "@/lib/procesos-ordenes";
import { nombreCorto } from "@/lib/tecnicos";
import AvisosFijos from "@/components/AvisosFijos";
import { avisosParaMi } from "@/lib/avisos-fijos-server";
import { esServicioHidrostatica, ordenesQueFaltan, CAMPOS_FALTAN, estaAfuera } from "@/lib/ordenes-estado";
import ListaOrdenes from "./lista-ordenes";
import { numerosPorCliente, ordenesPorCliente } from "@/lib/ordenes-cliente";
import InicioPestanas from "./inicio-pestanas";

// Hub de App Equipos Clientes (23-sep-2026, primera versión real --
// reemplaza el placeholder "próximamente"). Pedido explícito del
// usuario: de un vistazo, órdenes pendientes por trabajar y órdenes
// pendientes por despachar, y un botón para registrar una orden nueva
// ("a que te refieres con una tarjeta por tipo? me gustaria en la
// pantalla principal un hub donde se puedan ver rapidamente ordenes
// pendientes por trabajar, ordenes pendiente por despachar..." -- esto
// reemplazó la idea anterior de una tarjeta por tipo de equipo: el tipo
// de equipo quedó como un campo del formulario de la orden, no como
// pantallas separadas).
//
// "Pendientes por trabajar" agrupa Pendiente por trabajar + En proceso
// (ambas necesitan que alguien les ponga la mano) -- criterio de Claude,
// no especificado explícitamente por el usuario.
//
// La etiqueta de la segunda lista se cambió a "pendientes por entregar"
// (pedido explícito, 23-sep-2026) -- el estado interno sigue llamándose
// "Pendiente por despachar" (mismo valor que usa el resto del código,
// Registro incluido), solo cambió el texto que ve el usuario.
//
// Rediseño del 23-sep-2026 (pedido explícito, mismo día): las secciones
// de envío (antes "Tanques enviados a prueba hidrostática" y "Órdenes
// enviadas a reparación") se renombraron y se movieron al final de la
// lista; se agregó "Órdenes en espera" (Opción A: check + motivo en
// Actualizar estado de orden); cada título de sección muestra ahora un
// contador; y las que ya salieron a hidrostática/reparación (envio_a
// puesto, sin volver todavía) se excluyen de "Pendientes por trabajar"
// para no aparecer duplicadas -- ya tienen su propia sección más abajo.
export default async function AppClientesPage() {
  const supabase = createClient();
  const { user, profile } = await requirePermiso(supabase, "equipos_clientes");
  // V34: el técnico (rol con Pantalla de inicio "Mis órdenes asignadas")
  // tiene su propia pantalla.
  if (esTecnico(profile)) {
    return <InicioTecnico supabase={supabase} profile={profile} userId={user.id} />;
  }
  // Botón "+ Registrar orden" -- había pasado a ser fijo (item 14,
  // feedback sobre v40: "quita el toggle... pon un botón fijo de
  // Registrar orden en Inicio"), pero volvió a ser opcional además del
  // permiso (28-sep-2026, pedido explícito: "pon en personalizar mi menu,
  // el acceso a que puedan poner el boton de registro orden en inicio") --
  // ver ATAJOS_INICIO_CLIENTES en lib/nav-clientes.js y
  // PersonalizarMenuClientes.js. Sin valor guardado todavía (nadie lo ha
  // tocado en "Personalizar mi menú"), se sigue mostrando -- solo se
  // esconde para quien lo apague explícitamente.
  const puedeRegistrar = tieneAcceso(profile, "equipos_clientes_registrar");
  // V31 (pedido explícito, "si, apagado por default"): ahora solo sale si
  // la persona lo prendió en "Personalizar mi menú".
  const muestraBotonRegistrarInicio = profile?.atajos_inicio_clientes?.registrar_orden === true;
  const CAMPOS =
    "id, folio, no_orden_fisico, cliente_id, cliente_nombre_snapshot, tipo_equipo, tipo_equipo_otro, fecha, estado, que_se_hara, fecha_envio, fecha_envio_hidrostatica, fecha_retorno_tienda, reparacion_en_tienda, inspeccion_visual_realizada, fecha_listo_entrega, verificado_por, en_espera, motivo_espera, holds, tecnico_asignado_id";

  const [{ data: ajustes }, { data: porTrabajarRaw }, { data: porEntregar }, { data: enEspera }, { data: enHidrostatica }, { data: enReparacion }] =
    await Promise.all([
      // "Procesos órdenes" (ver más abajo, porEntregarConVerificacion).
      supabase.from("ajustes_app_clientes").select("*").eq("id", true).maybeSingle(),
      supabase
        .from("ordenes_equipos")
        .select(CAMPOS)
        .in("estado", ["Pendiente por trabajar", "En proceso"])
        .order("fecha"),
      supabase
        .from("ordenes_equipos")
        .select(CAMPOS)
        .eq("estado", "Pendiente por despachar")
        .order("fecha"),
      // Órdenes en espera (Opción A, pedido explícito: "necesito una
      // manera de poder dar seguimiento a ordenes que quedan en hold...
      // en casos por ejemplo que estamos esperando que lleguen una
      // piezas") -- se ven acá además de en su sección normal (arriba),
      // como aviso aparte, mientras no se hayan entregado.
      supabase
        .from("ordenes_equipos")
        .select(CAMPOS)
        .eq("en_espera", true)
        .neq("estado", "Entregado")
        .order("fecha"),
      // Avisos de "enviado a" (pedido explícito, 23-sep-2026: "estos deben
      // de figurar también en el inicio... pero en caso de que no haya
      // ninguna orden pues que no salga en inicio esto") -- solo mientras
      // sigue afuera: ya salió de la tienda (envio_a) pero todavía no ha
      // vuelto (sin fecha_retorno_tienda). Una vez que vuelve, deja de
      // aparecer aquí -- el seguimiento completo sigue viéndose en la
      // ficha de la orden.
      // Prueba hidrostática ya no depende de envio_a (23-sep-2026, ver
      // form-client.js de Actualizar estado de orden) -- ahora se rastrea
      // con su propia fecha, fecha_envio_hidrostatica.
      supabase
        .from("ordenes_equipos")
        .select(CAMPOS)
        .not("fecha_envio_hidrostatica", "is", null)
        .is("fecha_retorno_tienda", null)
        .order("fecha"),
      // Reparación ya no depende de "Status"/envio_a (26-sep-2026, ver
      // form-client.js de Actualizar estado de orden) -- lo que importa
      // es que YA se haya puesto fecha_envio (fecha de envío a taller o
      // proveedor), mismo criterio que ya usaba hidrostática con su
      // propia fecha.
      supabase
        .from("ordenes_equipos")
        .select(CAMPOS)
        .not("fecha_envio", "is", null)
        .is("fecha_retorno_tienda", null)
        // V122: sin las que se trabajaron en tienda (ver salioATaller).
        .eq("reparacion_en_tienda", false)
        .order("fecha"),
    ]);

  // Excluir de "Pendientes por trabajar" las que ya salieron a
  // hidrostática/reparación y todavía no vuelven -- ya se ven en sus
  // propias secciones más abajo (pedido explícito, para no duplicar).
  // V49 (nota: "me interesa que salgan las cosas por número de orden. O sea
  // en orden, no a lo loco"): todas las listas de Inicio van por número de
  // orden, de menor a mayor.
  const numeroDe = (o) => Number(String(o.no_orden_fisico ?? o.folio ?? "").replace(/\D/g, "")) || 0;
  const porNumero = (l) => [...(l || [])].sort((a, b) => numeroDe(a) - numeroDe(b));
  const porTrabajarSinMarca = porNumero(
    (porTrabajarRaw || []).filter((o) => !estaAfuera(o))
  );
  // V61 (nota del 3-nov): "cuando una orden sea devuelta de hold... que
  // aparezca con una notificación pequeña diciendo 'Hold respondido'".
  // V76 (pedido explícito, con foto: "al lado de proceso debe de decir
  // algo como que 'Le hace falta inspeccion visual'. Lo que quiero es
  // algo que llame la atencion") -- una hidrostática ya vuelta a tienda
  // pero sin la inspección visual (ver form-client.js de "Actualizar
  // estado de orden") se marca acá para el badge rojo de abajo.
  const porTrabajar = porTrabajarSinMarca.map((o) => {
    const holds = Array.isArray(o.holds) ? o.holds : [];
    const ultimo = holds[holds.length - 1];
    return {
      ...o,
      hold_respondido: !!ultimo && !ultimo.activo && !!ultimo.fecha_resolucion ? ultimo.fecha_resolucion : null,
      falta_inspeccion: esServicioHidrostatica(o.que_se_hara) && !!o.fecha_retorno_tienda && !o.inspeccion_visual_realizada,
      // V79 (pedido explícito, con foto: "cuando ya se le marque inspeccion
      // visual a un tanque cuando figure otra vez en ordenes pendientes por
      // trabajar que salga una nota azul que diga 'Le hace falta llenado'")
      // -- ya volvió de la prueba y ya tiene la inspección visual; sigue en
      // esta lista hasta que se le ponga la fecha de listo para entrega.
      falta_llenado: esServicioHidrostatica(o.que_se_hara) && !!o.fecha_retorno_tienda && !!o.inspeccion_visual_realizada,
    };
  });

  // V39 -- a quién está asignada cada orden (pedido explícito: "que los que
  // estén asignados lo diga en algún lado de cada orden, sutil. Los que no
  // tengan a nadie asignado que no diga nada"; maqueta, opción A).
  const idsTecnicos = [
    ...new Set(
      [porTrabajarRaw, porEntregar, enEspera, enHidrostatica, enReparacion]
        .flatMap((l) => l || [])
        .map((o) => o.tecnico_asignado_id)
        .filter(Boolean)
    ),
  ];
  const nombresTecnicos = {};
  if (idsTecnicos.length) {
    const { data: tecs } = await supabase.from("profiles").select("id, full_name").in("id", idsTecnicos);
    for (const t of tecs || []) nombresTecnicos[t.id] = nombreCorto(t.full_name);
  }

  // Aviso rojo de Hold activo hace más de 3 días (feature Hold,
  // 27-sep-2026, pedido explícito: "si, 3 dias") -- se cuenta desde que
  // empezó el Hold (hold.fecha_inicio), no desde el ingreso de la orden.
  const enEsperaConHold = porNumero(enEspera).map((o) => ({
    ...o,
    hold_fecha_inicio: holdActivo(o.holds)?.fecha_inicio || null,
  }));

  // "Pendiente verificar para despachar" (28-sep-2026, pedidos explícitos:
  // "que me aparezca una notificacion a mi en inicio... para orden que
  // esten en este paso yo ir a verificarlo" / "si lo que hace falta es
  // verificar la orden por pipe o Gugi, pues que en pendiente por
  // despacahr diga 'Pendiente verificar para despachar'") -- dentro de
  // "Pendientes por entregar", marca las que todavía no tienen
  // "Verificado por" puesto Y a las que ese paso de verdad les aplica
  // (Procesos órdenes puede haberlo desmarcado para ese tipo de equipo --
  // ver lib/procesos-ordenes.js). Solo en Inicio, a propósito ("y no se
  // donde mas") -- Registro de Órdenes y la ficha siguen mostrando el
  // badge genérico "Pendiente por despachar".
  const porEntregarConVerificacion = porNumero(porEntregar).map((o) => ({
    ...o,
    necesita_verificar: !o.verificado_por && requiereVerificacion(ajustes, o.tipo_equipo),
  }));
  // V57: las que faltan por verificar van en su propio paso.
  const porVerificar = porEntregarConVerificacion.filter((o) => o.necesita_verificar);
  const listasSinAviso = porEntregarConVerificacion.filter((o) => !o.necesita_verificar);
  // V115 (maqueta V114, A): si al mismo cliente le falta otra orden que
  // todavía no está lista, la orden lista lleva el aviso "No contactar
  // todavía…" (ver ordenesQueFaltan en lib/ordenes-estado.js).
  // V122 (maqueta V143, "1. b"): se buscan las órdenes abiertas de todos los
  // clientes del Inicio (no solo de las listas), para la etiqueta "Órdenes del
  // cliente: 2217 · 2218 · 2219".
  const idsClientes = [
    ...new Set(
      [porTrabajar, porEntregar, enEspera, enHidrostatica, enReparacion].flatMap((l) => (l || []).map((o) => o.cliente_id)).filter(Boolean)
    ),
  ];
  const { data: abiertasDeEsos } = idsClientes.length
    ? await supabase.from("ordenes_equipos").select(CAMPOS_FALTAN).in("cliente_id", idsClientes).neq("estado", "Entregado")
    : { data: [] };
  const delCliente = numerosPorCliente(abiertasDeEsos);
  const listasParaEntregar = listasSinAviso.map((o) => ({ ...o, faltan: ordenesQueFaltan(o, abiertasDeEsos, ajustes) }));

  // V51: avisos fijos de App Equipos de clientes.
  const avisosFijos = await avisosParaMi(supabase, { apps: ["clientes"], persona: profile });

  // V125 (maquetas V162–V164, "1. B", color "1"): "Por cliente". Cada orden del
  // Inicio una sola vez, con dónde está (si sale en dos secciones, manda la de
  // más arriba en esta lista), agrupadas por cliente: primero los de más
  // órdenes abiertas y, entre iguales, el que lleva más días.
  const porCliente = ordenesPorCliente({ enHold: enEsperaConHold, enHidrostatica, enReparacion, porVerificar, listasParaEntregar, porTrabajar });

  // V122 (maqueta V139, "1. A"): "Nota nueva" en las órdenes con una nota
  // interna de otra persona que todavía no he leído (se lee al abrir la
  // orden). Sin migration_111, no sale.
  const idsInicio = [...new Set([porTrabajar, porEntregar, enEspera, enHidrostatica, enReparacion].flatMap((l) => (l || []).map((o) => o.id)))];
  let notasNuevas = [];
  if (idsInicio.length) {
    const hace30 = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data: ns } = await supabase.from("ordenes_notas_internas").select("id, orden_id, user_id").in("orden_id", idsInicio).gte("creado_en", hace30).neq("user_id", user.id);
    if (ns?.length) {
      const { data: ls, error: eL } = await supabase.from("ordenes_notas_leidas").select("nota_id").eq("user_id", user.id).in("nota_id", ns.map((n) => n.id));
      if (!eL) {
        const leidas = new Set((ls || []).map((x) => x.nota_id));
        notasNuevas = [...new Set(ns.filter((n) => !leidas.has(n.id)).map((n) => n.orden_id))];
      }
    }
  }

  return (
    <div>
      <AppHeaderClientes />
      <div className="page" style={{ paddingTop: 24 }}>
        <NavArrowsClientesServer />
        <AvisosFijos avisos={avisosFijos} />

        {/* V125 (maquetas V162–V164): pestañas "Por estado" / "Por cliente". */}
        <InicioPestanas
          clientes={porCliente}
          arriba={
            <>
              {/* Botón "+ Registrar orden" -- alineado a la derecha (28-sep-2026,
                  pedido explícito: "el boton que sale en inicio de 'registar
                  orden', ponlo para la derecha, igual que como esta en registro
                  de ordenes"), mismo lugar donde vive ese botón en el encabezado
                  de Registro de Órdenes (ver registro-client.js). */}
              {puedeRegistrar && muestraBotonRegistrarInicio && (
                <div style={{ marginBottom: 16, display: "flex", justifyContent: "flex-end" }}>
                  <Link href="/app-clientes/ordenes/nueva">
                    <button className="btn btn-primary" type="button" style={{ marginTop: 0, width: "auto" }}>
                      + Registrar orden
                    </button>
                  </Link>
                </div>
              )}
            </>
          }
        >
        {/* V61 (nota del 3-nov): "necesito que arriba aparezca notificaciones para
            órdenes en hold": si hay alguna en Hold, sale arriba de todo, en rojo. */}
        {(enEspera || []).length > 0 && (
          <div className="hold-arriba">
            <div className="hold-arriba-t">
              {(enEspera || []).length === 1 ? "1 orden en Hold" : `${enEspera.length} órdenes en Hold`} esperando respuesta del cliente
            </div>
            <ListaOrdenes notasNuevas={notasNuevas} delCliente={delCliente}
              nombresTecnicos={nombresTecnicos}
              ordenes={enEsperaConHold}
              vacio="No hay órdenes en Hold."
              fechaCampo="fecha"
              fechaLabel="Fecha de ingreso a tienda"
              mostrarMotivoEspera
              diasDesdeCampo="hold_fecha_inicio"
              avisoHoldDias={3}
            />
          </div>
        )}

        <div className="section-title" style={{ marginTop: 0 }}>
          Órdenes pendientes por trabajar ({porTrabajar.length})
          <span className="section-fecha">Fecha de ingreso a tienda</span>
        </div>
        <ListaOrdenes notasNuevas={notasNuevas} delCliente={delCliente}
          nombresTecnicos={nombresTecnicos}
          ordenes={porTrabajar}
          vacio="No hay órdenes pendientes por trabajar."
          fechaCampo="fecha"
          fechaLabel="Fecha de ingreso a tienda"
          avisoAtrasadaDias={5}
          diasDesdeCampo="fecha_retorno_tienda"
        />

        {/* V57 -- "las órdenes que estén en pendientes de entregar pero que
            estén pendientes de verificar para despachar, ponlo en un paso
            aparte que se llame pendiente verificar, así no nos confundimos". */}
        <div className="section-title">
          Pendiente por verificar para despachar ({porVerificar.length})
          <span className="section-fecha">Fecha listo para entrega</span>
        </div>
        <ListaOrdenes notasNuevas={notasNuevas} delCliente={delCliente}
          nombresTecnicos={nombresTecnicos}
          ordenes={porVerificar}
          vacio="No hay órdenes pendientes de verificar."
          fechaCampo="fecha_listo_entrega"
          fechaLabel="Fecha listo para entrega"
          mostrarSinVerificar
        />

        <div className="section-title">
          Órdenes pendientes por entregar ({listasParaEntregar.length})
          <span className="section-fecha">Fecha listo para entrega</span>
        </div>
        {/* Aviso de "pendiente verificar" (28-sep-2026, pedido explícito: "que
            me aparezca una notificacion a mi en inicio y no se donde mas, para
            orden que esten en este paso yo ir a verificarlo"). Ampliado a todos
            los usuarios (28-sep-2026, feedback en vivo: "esto quizas sea bueno
            que lo vean todos los usuarios, para saber en que estado realmente
            esta la orden") -- antes solo lo veían Titular/Administrador. */}
        <ListaOrdenes notasNuevas={notasNuevas} delCliente={delCliente}
          nombresTecnicos={nombresTecnicos}
          ordenes={listasParaEntregar}
          vacio="No hay órdenes pendientes por entregar."
          fechaCampo="fecha_listo_entrega"
          fechaLabel="Fecha listo para entrega"
          mostrarSinVerificar
        />

        {/* Estas 3 secciones ahora siempre se muestran, aunque estén en 0
            (25-sep-2026, pedido explícito: "pon que aparezcan las otra
            secciones aunque no tengan ordenes, solo para que se sepa que
            esta en '0'") -- antes se escondían por completo si no había
            ninguna orden en ese estado ("en caso de que no haya ninguna
            orden pues que no salga en inicio esto", pedido de v28), pero
            tras probar en vivo el usuario prefirió verlas siempre. */}
        {/* "En Hold" (pedido explícito, ronda grande de feedback,
            27-sep-2026: renombrar "Órdenes en espera" en Inicio y también
            el badge "En espera" en todos lados). */}
        {(enEspera || []).length === 0 && (
          <>
            <div className="section-title">
              Órdenes en Hold (0)
              <span className="section-fecha">Fecha de ingreso a tienda</span>
            </div>
            <ListaOrdenes notasNuevas={notasNuevas} delCliente={delCliente} nombresTecnicos={nombresTecnicos} ordenes={[]} vacio="No hay órdenes en Hold." />
          </>
        )}

        <div className="section-title">
          Órdenes en prueba hidrostáticas ({(enHidrostatica || []).length})
          <span className="section-fecha">Fecha enviado</span>
        </div>
        <ListaOrdenes notasNuevas={notasNuevas} delCliente={delCliente}
          nombresTecnicos={nombresTecnicos}
          ordenes={porNumero(enHidrostatica)}
          vacio="No hay órdenes en prueba hidrostática."
          fechaCampo="fecha_envio_hidrostatica"
          fechaLabel="Fecha enviado"
          mostrarDiasAfuera
          diasAfueraMinimo={15}
        />

        <div className="section-title">
          Órdenes enviadas a reparación ({(enReparacion || []).length})
          <span className="section-fecha">Fecha enviado</span>
        </div>
        <ListaOrdenes notasNuevas={notasNuevas} delCliente={delCliente}
          nombresTecnicos={nombresTecnicos}
          ordenes={porNumero(enReparacion)}
          vacio="No hay órdenes enviadas a reparación."
          fechaCampo="fecha_envio"
          fechaLabel="Fecha enviado"
          mostrarDiasAfuera
        />
        </InicioPestanas>
      </div>
    </div>
  );
}
