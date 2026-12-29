"use client";

import { facturaValida, motivoNoConciliable } from "@/lib/conciliacion";
import BotonFacturarADM from "@/components/BotonFacturarADM";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registrarCambio } from "@/lib/audit-client";
import { calcularEstadoOrden, esServicioHidrostatica, esServicioReparacion } from "@/lib/ordenes-estado";
import { hoyISO } from "@/lib/fechas";
import { formatFechaDDMMAAAADeDate } from "@/lib/format";
import {
  holdActivo,
  diasEnHold,
  resumenHold,
  crearHold,
  editarHold,
  labelTipoHold,
  consultasDe,
  responderHold,
  respuestasHoldTexto,
} from "@/lib/holds";
import HoldConsultas from "@/components/HoldConsultas";
import { useDenegado } from "@/lib/useDenegado";
import { IconLock, IconCheck } from "@/components/icons";
import ConInfo from "@/components/ConInfo";
import InformeIncompleto from "@/components/InformeIncompleto";

const VERIFICADO_POR = ["Pipe", "Gugi"];
const MEDIOS_NOTIFICACION = ["Llamada", "WhatsApp", "Correo", "Otro"];

// Antes, todo error al guardar en este wizard (cualquier paso, Hold
// incluido) mostraba el mismo "No se pudo guardar. Intenta de nuevo." sin
// más detalle -- feedback en vivo, 29-sep-2026: "trate de guardar este
// hold desde otro usuario que no es el mio y me dio este error. en mi
// usuario (titular) tambien me esta dando ese error" (el mismo mensaje
// genérico para cualquier usuario, incluido el Titular, hace pensar en un
// error real de guardado -- no de permisos -- que sin el mensaje real de
// Supabase no se puede diagnosticar a ciegas). Ahora se muestra el
// `.message` real del error cuando está disponible, igual que ya hace
// "Editar equipo".
function mensajeError(e) {
  return e?.message ? `No se pudo guardar: ${e.message}` : "No se pudo guardar. Intenta de nuevo.";
}

// Rediseño completo de "Actualizar estado de orden" (wizard, ronda grande
// de feedback, 27-sep-2026) -- mockup aprobado ("nítido") en
// Main.dc.html. Reemplaza el formulario de un solo bloque con un botón
// "Guardar seguimiento" al final por una cadena de pasos que se van
// desbloqueando uno a uno, cada uno con su propio "Guardar y continuar"
// que graba en la base de datos DE INMEDIATO (no hay un botón maestro de
// guardar -- así lo mostraba el mockup aprobado). Reúne, todo en esta
// misma pantalla:
//   - Item 34: validación en cadena (cada paso se habilita solo cuando el
//     anterior ya está guardado).
//   - Item 32: "Fecha de entrega al cliente" depende de "Verificado por",
//     ya no de las notificaciones.
//   - Item 43 (pedido explícito, mid-flow): "Nombre de quien recibe" y
//     "Factura de repuesto o servicio" pasan de opcionales a obligatorios
//     antes de cerrar la orden -- por eso quedan unidos con "Fecha de
//     entrega al cliente" en un solo paso ("Cierre de la orden"): no se
//     puede guardar la fecha de entrega sin los tres datos completos.
//   - Item 33: modal de Hold unificado (una sola pregunta obligatoria +
//     código de pieza opcional, ver lib/holds.js).
//   - Item 31: con un Hold activo, todo el Seguimiento queda bloqueado
//     EXCEPTO Repuestos utilizados (siempre disponible, como en el
//     mockup).
//   - Item 45: los pasos bloqueados no usan el atributo `disabled`
//     nativo -- son clickeables, y el click muestra el motivo + una
//     sacudida ("click denegado", ver lib/useDenegado.js) en vez de no
//     hacer nada.
export default function EditarSeguimientoForm({
  orden,
  puedeVerificar = true,
  // V34: "Notificaciones al cliente" y "Cierre de la orden" son de la
  // tienda -- cada uno con su permiso (el técnico los ve con candado).
  puedeNotificar = true,
  puedeCerrar = true,
  // "Procesos órdenes" (28-sep-2026, pedido explícito: "agrega una
  // seccion de 'procesos ordenes' para quitar el paso de 'verificado
  // por' en los equipos que le quite el check") -- por tipo de equipo,
  // ver lib/procesos-ordenes.js. `true` por default para que un valor
  // faltante (llamada vieja, prop olvidada) nunca cambie el
  // comportamiento de siempre sin querer.
  requiereVerificacion = true,
  piezas = [],
  puedeEditarHold = false,
  // V32: quién hace el cambio, para la bitácora de la cotización.
  nombreUsuario = "",
  // V38 (pedido explícito: "dentro ponlo simplificado. Puedes quitar las
  // otras secciones que el técnico no llena, no le aporta en nada que esté
  // ahí"; maqueta-v38-2.html): al rol Técnico no le salen No. de
  // cotización, Verificado por, Notificaciones al cliente ni Cierre de la
  // orden (antes le salían con candado).
  esTecnico = false,
  // V38 -- quien puede abrir el Informe de mantenimiento (para el botón
  // "Llenar el informe" de los reguladores).
  puedeVerInforme = false,
  // V151 -- el informe que se empezó y le falta algo (informes_borrador), o null.
  borradorInforme = null,
}) {
  const supabase = createClient();
  const router = useRouter();
  const denegado = useDenegado();

  const esHidrostatica = esServicioHidrostatica(orden.que_se_hara);
  const esReparacion = esServicioReparacion(orden.que_se_hara);
  // V38 -- Informe de mantenimiento obligatorio en los reguladores (pedido
  // explícito: "quiero incentivarlo a que lo haga... que no le deje poner
  // fecha de listo si no ha hecho el informe"; propuesta aprobada con "ya
  // puedes trabajar en el código"): el técnico no puede poner "listo" sin
  // informe; el Titular y los administradores ven un aviso, pero pueden.
  const esRegulador = orden.tipo_equipo === "Reguladores";
  const tieneInforme = !!orden.informe_mantenimiento;
  const faltaInforme = esRegulador && !tieneInforme;

  // `ordenLocal` es la única fuente de verdad de lo que YA está guardado
  // en la base de datos -- se actualiza justo después de cada guardado
  // exitoso (ver guardarCampos). De ahí salen tanto los valores mostrados
  // como si cada paso está "hecho" o no.
  const [ordenLocal, setOrdenLocal] = useState(() => ({
    ...orden,
    holds: orden.holds || [],
    bitacora_orden: orden.bitacora_orden || [],
    notificaciones_cliente: orden.notificaciones_cliente || [],
    repuestos_usados_detalle:
      Array.isArray(orden.repuestos_usados_detalle) && orden.repuestos_usados_detalle.length > 0
        ? orden.repuestos_usados_detalle
        : (orden.repuestos_usados || "")
            .split(",")
            .map((r) => r.trim())
            .filter(Boolean)
            .map((nombre) => ({ nombre, origen: "manual" })),
  }));

  // "Se trabajó en tienda, no fue necesario enviarlo a taller" (1-oct-2026,
  // pedido explícito: "no siempre aplica 'fecha de envio a taller' Hay
  // veces que son cosas que lo podemos resolver ahi mismo en tienda sin
  // necesidad de enviarlo") -- columna nueva `reparacion_en_tienda`
  // (migration_45.sql). Al marcarla, ni "Fecha de envío a taller o
  // proveedor" ni "Fecha de retorno a tienda" aplican para esta orden (si
  // nunca salió, tampoco "regresó") -- la orden pasa directo de recibida a
  // "Listo para entrega", igual que ya pasa con cualquier otro tipo de
  // equipo sin Seguimiento de envío/retorno.
  const trabajadoEnTienda = esReparacion && !!ordenLocal.reparacion_en_tienda;
  const muestraRetorno = (esReparacion && !trabajadoEnTienda) || esHidrostatica;

  const hold = holdActivo(ordenLocal.holds);

  // Valores en edición de cada paso simple (fecha/select/checkbox), por
  // id de paso -- separados de ordenLocal para que escribir en un campo
  // no "adelante" la cadena hasta que de verdad se guarde (item 34).
  const [drafts, setDrafts] = useState({});
  const [editando, setEditando] = useState(null); // id del paso "Hecho" reabierto para editar, o null
  const [explicado, setExplicado] = useState(null); // id del paso bloqueado cuya explicación está visible
  const [guardandoPaso, setGuardandoPaso] = useState(null);
  const [erroresPaso, setErroresPaso] = useState({});
  // Seguimiento abierto por default (28-sep-2026: primero se pidió
  // colapsado por default -- "pon que por default no se vea la parte de
  // llenar el seguimiento, que uno tenga que darle click" -- y el mismo
  // día se revirtió: "pon que seguimiento este abierto, no colapsado
  // asi"). El botón para colapsarlo/expandirlo se deja tal cual, solo
  // cambia el estado inicial.
  const [seguimientoAbierto, setSeguimientoAbierto] = useState(true);

  function draftDe(id, actual) {
    return drafts[id] !== undefined ? drafts[id] : actual ?? "";
  }
  // Fechas del Seguimiento con la fecha de hoy puesta por default
  // (28-sep-2026, pedido explícito: "al actualizar alguna fecha del
  // seguimiento, que por default se ponga la fecha de hoy, y que se
  // pueda cambiar en caso de ser necesario") -- se resuelve pasándole a
  // `draftDe`/`useState` `actual || hoyISO()` en cada campo de fecha en
  // vez de acá adentro, para no afectar "Verificado por" (que también
  // usa `draftDe` pero no es una fecha). Sigue totalmente editable, esto
  // solo cambia el valor con el que arranca el campo la primera vez.
  function setDraft(id, valor) {
    setDrafts((d) => ({ ...d, [id]: valor }));
  }
  function abrirEdicion(id, valorActual) {
    setDrafts((d) => ({ ...d, [id]: valorActual }));
    setErroresPaso((e) => ({ ...e, [id]: "" }));
    setEditando(id);
  }
  function clickBloqueado(id) {
    denegado.denegar(id);
    setExplicado((cur) => (cur === id ? null : id));
  }

  // Guarda cambios de inmediato (item 35: auto-guardado por paso) --
  // recalcula el estado solo, según lib/ordenes-estado.js, y deja anotado
  // el cambio en el historial con antes/después (item 20).
  async function guardarCampos(cambiosParciales) {
    const datosAnteriores = ordenLocal;
    const combinado = { ...ordenLocal, ...cambiosParciales };
    const nuevoEstado = calcularEstadoOrden(combinado);
    const cambiosFinal = { ...cambiosParciales, estado: nuevoEstado, updated_at: new Date().toISOString() };

    await registrarCambio(supabase, {
      tabla: "ordenes_equipos",
      registroId: orden.id,
      accion: "editar",
      datosAnteriores,
      datosNuevos: { ...combinado, estado: nuevoEstado },
    });

    const { error: err } = await supabase.from("ordenes_equipos").update(cambiosFinal).eq("id", orden.id);
    if (err) throw err;

    setOrdenLocal((prev) => ({ ...prev, ...cambiosFinal }));
  }

  async function guardarPasoSimple(id, campos) {
    setGuardandoPaso(id);
    setErroresPaso((e) => ({ ...e, [id]: "" }));
    try {
      await guardarCampos(campos);
      setEditando(null);
      setDrafts((d) => {
        const nuevo = { ...d };
        delete nuevo[id];
        return nuevo;
      });
    } catch (e) {
      setErroresPaso((er) => ({ ...er, [id]: mensajeError(e) }));
    } finally {
      setGuardandoPaso(null);
    }
  }

  // ---------------------------------------------------------------
  // Hold (item 33: modal unificado -- una consulta obligatoria + código
  // de pieza opcional; ver lib/holds.js para la retrocompatibilidad con
  // Holds guardados antes de este cambio).
  //
  // Editar un Hold activo (item 6, feedback sobre v40, pedido explícito:
  // "pon el permiso en administración") -- mismo modal, en modo edición
  // (holdEditando), gateado por el permiso equipos_clientes_editar_hold
  // (exclusivo de Administradores, ver puedeEditarHold).
  //
  // Confirmación antes de guardar (item 6.1, pedido explícito: "agrega
  // confirmacion cuando se ponga en hold") -- confirmarHold() ya no
  // guarda directo al primer click: primero muestra un resumen
  // (confirmandoHold) y hace falta un segundo click para guardar de
  // verdad, tanto al crear como al editar un Hold.
  // ---------------------------------------------------------------
  const [holdModalAbierto, setHoldModalAbierto] = useState(false);
  const [holdEditando, setHoldEditando] = useState(false);
  const [confirmandoHold, setConfirmandoHold] = useState(false);
  // V50: varias consultas, una por punto, cada una con su respuesta.
  const [consultasHold, setConsultasHold] = useState([""]);
  const [holdError, setHoldError] = useState("");
  const [guardandoHold, setGuardandoHold] = useState(false);

  // Respuestas del cliente a cada consulta del Hold activo (null = las guardadas).
  const [respuestasEdit, setRespuestasEdit] = useState(null);
  const respuestasHold = respuestasEdit || consultasDe(hold).map((c) => ({ respuesta: c.respuesta, comentario: c.comentario || "" }));
  const setRespuesta = (i, cambios) =>
    setRespuestasEdit(respuestasHold.map((r, j) => (j === i ? { ...r, ...cambios } : r)));
  const consultasLimpias = consultasHold.map((t) => t.trim()).filter(Boolean);

  function abrirHoldModal() {
    setConsultasHold([""]);
    setHoldError("");
    setHoldEditando(false);
    setConfirmandoHold(false);
    setHoldModalAbierto(true);
  }

  // Abrir el modal en modo edición, con los datos del Hold activo ya
  // puestos (item 6).
  function abrirEditarHold() {
    if (!hold) return;
    setConsultasHold(consultasDe(hold).map((c) => c.texto));
    setHoldError("");
    setHoldEditando(true);
    setConfirmandoHold(false);
    setHoldModalAbierto(true);
  }

  function cerrarHoldModal() {
    setHoldModalAbierto(false);
    setConfirmandoHold(false);
    setHoldEditando(false);
  }

  async function confirmarHold() {
    if (!consultasLimpias.length) {
      setHoldError("Escribe la consulta para el cliente.");
      return;
    }
    if (!confirmandoHold) {
      setHoldError("");
      setConfirmandoHold(true);
      return;
    }
    setGuardandoHold(true);
    setHoldError("");
    try {
      if (holdEditando && hold) {
        const editado = editarHold(hold, { consultas: consultasLimpias });
        const holdsNuevo = ordenLocal.holds.map((h) => (h.id === hold.id ? editado : h));
        await guardarCampos({ holds: holdsNuevo, motivo_espera: resumenHold(editado) });
      } else {
        const nuevo = crearHold({ consultas: consultasLimpias });
        await guardarCampos({
          holds: [...ordenLocal.holds, nuevo],
          en_espera: true,
          motivo_espera: resumenHold(nuevo),
        });
      }
      setHoldModalAbierto(false);
      setConfirmandoHold(false);
      setHoldEditando(false);
      setRespuestasEdit(null);
    } catch (e) {
      setHoldError(mensajeError(e));
    } finally {
      setGuardandoHold(false);
    }
  }

  // V50 -- Lo que contestó el cliente en cada consulta. Se puede guardar
  // aunque falte alguna (la orden sigue en Hold, "1. sí"); cuando están
  // todas contestadas, el Hold se resuelve y la orden sale de Hold sola.
  // Ya NO se agrega nada a "Códigos a cobrar" al autorizar (pedido del
  // 29-sep-2026: "que no salga ese hold en codigos a cobrar"); la Bitácora
  // de la orden guarda las consultas con sus respuestas.
  async function guardarRespuestasHold() {
    // V62: basta un Sí/No o un comentario en alguna consulta.
    if (!hold || !respuestasHold.some((r) => r.respuesta || String(r.comentario || "").trim())) {
      denegado.denegar("resolverHold");
      return;
    }
    setGuardandoHold(true);
    setHoldError("");
    try {
      const nuevo = responderHold(hold, respuestasHold);
      const holdsNuevo = ordenLocal.holds.map((h) => (h.id === hold.id ? nuevo : h));
      if (nuevo.activo) {
        await guardarCampos({ holds: holdsNuevo, motivo_espera: resumenHold(nuevo) });
      } else {
        const bitacoraNuevo = [
          {
            fecha: hoyISO(),
            tipo: "hold_resuelto",
            texto: `${labelTipoHold(nuevo)} — ${consultasDe(nuevo).map((c, i, l) => `${l.length > 1 ? `${i + 1}. ` : ""}${c.texto}`).join(" · ")}`,
            detalle: `Respuesta del cliente: ${respuestasHoldTexto(nuevo)}`,
            fecha_inicio_hold: hold.fecha_inicio,
          },
          ...ordenLocal.bitacora_orden,
        ];
        await guardarCampos({
          holds: holdsNuevo,
          en_espera: false,
          motivo_espera: null,
          bitacora_orden: bitacoraNuevo,
        });
      }
      setRespuestasEdit(null);
    } catch (e) {
      setHoldError(mensajeError(e));
    } finally {
      setGuardandoHold(false);
    }
  }

  // ---------------------------------------------------------------
  // Repuestos utilizados -- siempre disponible, con o sin Hold activo
  // (item 31). Cada Agregar/Quitar se guarda de inmediato.
  // ---------------------------------------------------------------
  const repuestos = ordenLocal.repuestos_usados_detalle;
  const [nuevoRepuesto, setNuevoRepuesto] = useState("");
  const [errorCodigoNoRegistrado, setErrorCodigoNoRegistrado] = useState("");
  const [guardandoRepuestos, setGuardandoRepuestos] = useState(false);
  const [errorRepuestos, setErrorRepuestos] = useState("");
  const [repuestoAEliminar, setRepuestoAEliminar] = useState(null);
  const [motivoEliminarRepuesto, setMotivoEliminarRepuesto] = useState("");
  const [motivoEliminarError, setMotivoEliminarError] = useState(false);

  // No tenía try/catch antes -- un error acá (guardarCampos lanza el error
  // real de Supabase) se quedaba sin ningún mensaje visible. Mismo arreglo
  // que el resto del wizard (ver mensajeError arriba).
  async function guardarRepuestos(listaNueva, cambiosExtra = {}) {
    setGuardandoRepuestos(true);
    setErrorRepuestos("");
    try {
      await guardarCampos({
        repuestos_usados_detalle: listaNueva,
        repuestos_usados: listaNueva.map((r) => r.nombre).join(", ") || null,
        ...cambiosExtra,
      });
    } catch (e) {
      setErrorRepuestos(mensajeError(e));
    } finally {
      setGuardandoRepuestos(false);
    }
  }

  // V31 (pedido explícito: "que no te permita escribir nada que no esté
  // registrado en códigos a cobrar"; confirmado "con aviso rojo y que no
  // permita guardar"): se sigue escribiendo y salen abajo los códigos que
  // coinciden, pero solo se agrega si es un código registrado en Base de
  // datos › Códigos a cobrar (para este tipo de equipo). Si se escribe solo
  // el código ("REG-001"), se agrega como "código · descripción".
  const piezasPermitidas = piezas.filter(
    (p) =>
      !p.tipos_equipo ||
      p.tipos_equipo.length === 0 ||
      (orden.tipo_equipo && p.tipos_equipo.includes(orden.tipo_equipo))
  );
  const etiquetaPieza = (p) => (p.codigo ? `${p.codigo} · ${p.nombre}` : p.nombre);

  function piezaRegistrada(texto) {
    const t = texto.trim().toLowerCase();
    if (!t) return null;
    return (
      piezasPermitidas.find((p) => etiquetaPieza(p).toLowerCase() === t) ||
      piezasPermitidas.find((p) => p.codigo && p.codigo.trim().toLowerCase() === t) ||
      null
    );
  }

  async function agregarRepuesto() {
    const valor = nuevoRepuesto.trim();
    if (!valor) return;
    const pieza = piezaRegistrada(valor);
    if (!pieza) {
      setErrorCodigoNoRegistrado(
        "Ese código no está registrado en Códigos a cobrar. Elige uno de la lista que sale al escribir."
      );
      return;
    }
    setErrorCodigoNoRegistrado("");
    setNuevoRepuesto("");
    await guardarRepuestos([...repuestos, { nombre: etiquetaPieza(pieza), origen: "manual" }]);
  }

  function quitarRepuesto(i) {
    const item = repuestos[i];
    if (item?.origen === "autorizado") {
      setRepuestoAEliminar(i);
      setMotivoEliminarRepuesto("");
      setMotivoEliminarError(false);
      return;
    }
    guardarRepuestos(repuestos.filter((_, idx) => idx !== i));
  }

  function cancelarEliminarRepuesto() {
    setRepuestoAEliminar(null);
  }

  async function confirmarEliminarRepuestoAutorizado() {
    const motivoLimpio = motivoEliminarRepuesto.trim();
    if (!motivoLimpio) {
      setMotivoEliminarError(true);
      return;
    }
    const nombre = repuestos[repuestoAEliminar]?.nombre;
    const listaNueva = repuestos.filter((_, idx) => idx !== repuestoAEliminar);
    const bitacoraNuevo = [
      { fecha: hoyISO(), tipo: "repuesto_eliminado", texto: `Repuesto autorizado eliminado: ${nombre}`, detalle: motivoLimpio },
      ...ordenLocal.bitacora_orden,
    ];
    setRepuestoAEliminar(null);
    await guardarRepuestos(listaNueva, { bitacora_orden: bitacoraNuevo });
  }

  // ---------------------------------------------------------------
  // V32 -- No. de cotización (pedido explícito, opción C de la maqueta):
  // un enlace discreto "+ Agregar No. de cotización"; ya puesto se ve
  // "Cotización: X · Editar · Quitar" (Quitar pide confirmar, sin motivo).
  // Se ve en la ficha de la orden y, al cerrar, la Factura sale ya
  // escrita con este número. Cada vez que se agrega, cambia o quita queda
  // anotado en la bitácora de la orden con la fecha y quién lo hizo.
  // Siempre disponible, con o sin Hold (no es parte de la cadena).
  // ---------------------------------------------------------------
  const [cotizacionModo, setCotizacionModo] = useState(null); // null | "editar" | "quitar"
  const [draftCotizacion, setDraftCotizacion] = useState("");
  const [guardandoCotizacion, setGuardandoCotizacion] = useState(false);
  const [errorCotizacion, setErrorCotizacion] = useState("");

  function abrirCotizacion() {
    setDraftCotizacion(ordenLocal.cotizacion || "");
    setErrorCotizacion("");
    setCotizacionModo("editar");
  }

  async function guardarCotizacion(valor) {
    const anterior = (ordenLocal.cotizacion || "").trim();
    const nuevo = (valor || "").trim();
    if (cotizacionModo === "editar" && !nuevo) {
      setErrorCotizacion("Escribe el No. de cotización.");
      return;
    }
    if (nuevo === anterior) {
      setCotizacionModo(null);
      return;
    }
    const texto = !anterior
      ? `Cotización agregada: ${nuevo}`
      : !nuevo
      ? `Cotización quitada: ${anterior}`
      : `Cotización cambiada: ${anterior} → ${nuevo}`;
    setGuardandoCotizacion(true);
    setErrorCotizacion("");
    try {
      await guardarCampos({
        cotizacion: nuevo || null,
        bitacora_orden: [
          { fecha: hoyISO(), tipo: "cotizacion", texto, usuario: nombreUsuario || null },
          ...(ordenLocal.bitacora_orden || []),
        ],
      });
      setCotizacionModo(null);
      // V140 (maqueta V182, "3"): la Factura del Cierre ya no sigue a la
      // cotización (antes se llenaba sola con ella).
    } catch (e) {
      setErrorCotizacion(mensajeError(e));
    } finally {
      setGuardandoCotizacion(false);
    }
  }

  // ---------------------------------------------------------------
  // Cadena de pasos (item 34). "Hecho" se lee directo de ordenLocal --
  // no hace falta una bandera aparte: si el campo tiene valor, el paso
  // ya está guardado.
  // ---------------------------------------------------------------
  const envioReparacionHecho = !!ordenLocal.fecha_envio;
  const envioHidrostaticaHecho = !!ordenLocal.fecha_envio_hidrostatica;

  let retornoDesbloqueado = true;
  if (esReparacion && esHidrostatica) retornoDesbloqueado = envioReparacionHecho && envioHidrostaticaHecho;
  else if (esReparacion) retornoDesbloqueado = envioReparacionHecho;
  else if (esHidrostatica) retornoDesbloqueado = envioHidrostaticaHecho;
  const retornoHecho = !!ordenLocal.fecha_retorno_tienda;
  // V76 (pedido explícito, con foto: "Poner que la parte de inspeccion
  // visual realizada esté separado de la fecha de retorno a tienda. que
  // vaya despues del retorno a tienda") -- antes se guardaban juntas en
  // el mismo paso ("Fecha de retorno a tienda"); ahora "Inspección visual
  // realizada" es su propio paso de la cadena, que se desbloquea al
  // guardar el retorno, y "Fecha de listo para entrega" ya no se puede
  // poner (en una hidrostática) sin haberla hecho -- así no se puede
  // saltar por accidente.
  const inspeccionDesbloqueada = retornoHecho;
  const inspeccionHecho = !!ordenLocal.inspeccion_visual_realizada;

  const listoDesbloqueadoNormal = muestraRetorno ? (esHidrostatica ? inspeccionHecho : retornoHecho) : true;
  // V38 -- el técnico no ve el envío a taller ni el retorno ("solo lo que
  // él llena": la fecha de listo). En una reparación que nunca salió al
  // taller, puede poner "listo" igual: al guardarlo queda marcado "Se
  // trabajó en tienda" (si la terminó él sin enviarla, se trabajó aquí). Si
  // la tienda ya la envió al taller (o es una prueba hidrostática), espera a
  // que la tienda ponga la fecha de retorno.
  const listoEnTiendaPorTecnico =
    esTecnico && esReparacion && !esHidrostatica && !ordenLocal.fecha_envio && !ordenLocal.fecha_retorno_tienda;
  const listoDesbloqueado = listoDesbloqueadoNormal || listoEnTiendaPorTecnico;
  const listoHecho = !!ordenLocal.fecha_listo_entrega;
  // V38 -- el botón del técnico dice qué terminó en vez de "Guardar"
  // (pedido explícito: "en vez de 'guardar' pon 'Mantenimiento listo'. o
  // qué propones?" → según el servicio: Mantenimiento / Reparación /
  // Trabajo).
  const servicioSinTildes = (orden.que_se_hara || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const textoListoTecnico = esReparacion
    ? "✓ Reparación lista"
    : servicioSinTildes.includes("mantenimiento")
      ? "✓ Mantenimiento listo"
      : "✓ Trabajo listo";

  // `editando !== "listo"` agregado (28-sep-2026, feedback en vivo, item 13:
  // "que no permita poner 'verificado por' si aun no tiene 'fecha de listo
  // para entrega'") -- sin esto, reabrir "Fecha de listo para entrega" con
  // "Editar" y vaciar el campo (para corregirlo, item 14) dejaba "Verificado
  // por" con pinta de desbloqueado aunque en pantalla ya no se viera ninguna
  // fecha, porque el valor guardado (el que de verdad manda) no cambia hasta
  // que se guarda. Ahora, mientras "listo" está abierto editándose, este
  // paso se re-bloquea solo -- vuelve a desbloquearse al guardar (o al
  // cancelar, porque ordenLocal no se tocó).
  const verificadoDesbloqueado = listoHecho && editando !== "listo";
  const verificadoHecho = !!ordenLocal.verificado_por;

  // Sin "Verificado por" requerido para este tipo de equipo (Procesos
  // órdenes), Notificaciones/Cierre dependen directo de "listo para
  // entrega" en vez de esperar la verificación.
  const notifCierreDesbloqueado = requiereVerificacion ? verificadoHecho : listoHecho;

  const cierreHecho = !!ordenLocal.fecha_entrega_cliente;

  // Los 4 `draftDe(id, ...)` de acá abajo se leen con el MISMO fallback que
  // usa su <input> al mostrarse (`ordenLocal.campo || hoyISO()`), no con ""
  // (28-sep-2026, feedback en vivo, item 2: "mira ahora estoy tratando de
  // guardar eso y me sale este error 'Indica la fecha de listo para
  // entrega.' pero ya tengo la fecha puesta"). El bug: si el campo se deja
  // con la fecha de hoy puesta por default y nunca se toca a mano,
  // `drafts[id]` queda `undefined` -- antes eso hacía que el guardado leyera
  // "" (fallback viejo) y disparara el error de validación aunque en
  // pantalla ya se viera una fecha válida.
  function guardarEnvioReparacion() {
    const valor = draftDe("envio_reparacion", ordenLocal.fecha_envio || hoyISO()).trim();
    if (!valor) {
      setErroresPaso((e) => ({ ...e, envio_reparacion: "Indica la fecha de envío." }));
      return;
    }
    if (valor < orden.fecha) {
      setErroresPaso((e) => ({ ...e, envio_reparacion: "No puede ser anterior a la fecha de ingreso de la orden." }));
      return;
    }
    guardarPasoSimple("envio_reparacion", { fecha_envio: valor, envio_a: "Reparación" });
  }

  function guardarEnvioHidrostatica() {
    const valor = draftDe("envio_hidrostatica", ordenLocal.fecha_envio_hidrostatica || hoyISO()).trim();
    if (!valor) {
      setErroresPaso((e) => ({ ...e, envio_hidrostatica: "Indica la fecha de envío." }));
      return;
    }
    if (valor < orden.fecha) {
      setErroresPaso((e) => ({ ...e, envio_hidrostatica: "No puede ser anterior a la fecha de ingreso de la orden." }));
      return;
    }
    guardarPasoSimple("envio_hidrostatica", { fecha_envio_hidrostatica: valor });
  }

  function guardarRetorno() {
    const valor = draftDe("retorno", ordenLocal.fecha_retorno_tienda || hoyISO()).trim();
    if (!valor) {
      setErroresPaso((e) => ({ ...e, retorno: "Indica la fecha de retorno a tienda." }));
      return;
    }
    guardarPasoSimple("retorno", { fecha_retorno_tienda: valor });
  }

  // V76: "Inspección visual realizada" como su propio paso (ver nota más
  // arriba). Solo avanza si se marca la casilla -- si no, se queda
  // bloqueado (así no se olvida).
  function guardarInspeccion() {
    const valor = drafts.inspeccion !== undefined ? drafts.inspeccion : inspeccionHecho;
    if (!valor) {
      setErroresPaso((e) => ({ ...e, inspeccion: "Marca la casilla para confirmar que ya se hizo." }));
      return;
    }
    guardarPasoSimple("inspeccion", { inspeccion_visual_realizada: true });
  }
  function borrarInspeccion() {
    guardarPasoSimple("inspeccion", { inspeccion_visual_realizada: false });
  }

  function guardarListo() {
    if (faltaInforme && esTecnico) {
      setErroresPaso((e) => ({ ...e, listo: borradorInforme ? "Primero termina el Informe de mantenimiento." : "Primero llena el Informe de mantenimiento." }));
      return;
    }
    const valor = draftDe("listo", ordenLocal.fecha_listo_entrega || hoyISO()).trim();
    if (!valor) {
      setErroresPaso((e) => ({ ...e, listo: "Indica la fecha de listo para entrega." }));
      return;
    }
    // No tiene sentido que el equipo quede "listo para entrega" antes de
    // haber vuelto a la tienda (feedback en vivo, 29-sep-2026, pedido
    // explícito, con captura mostrando justo ese caso) -- mismo patrón que
    // las demás validaciones de fecha de este wizard.
    if (ordenLocal.fecha_retorno_tienda && valor < ordenLocal.fecha_retorno_tienda) {
      setErroresPaso((e) => ({ ...e, listo: "No puede ser anterior a la fecha de retorno a tienda." }));
      return;
    }
    guardarPasoSimple(
      "listo",
      listoEnTiendaPorTecnico && !listoDesbloqueadoNormal
        ? { fecha_listo_entrega: valor, reparacion_en_tienda: true }
        : { fecha_listo_entrega: valor }
    );
  }

  // Permite borrar la fecha de listo ya guardada (28-sep-2026, feedback en
  // vivo, item 14: "no me deja borrarle la fecha de listo para entrega, por
  // si se llena por error, debe de permitir borrarse, y eso que obviamente
  // figure en la bitacora") -- `guardarListo` de arriba sigue exigiendo una
  // fecha (no tendría sentido "Guardar" en blanco), así que esto es un botón
  // aparte, solo visible reabriendo el paso con "Editar". Usa
  // `guardarPasoSimple` directo (sin pasar por la validación de
  // `guardarListo`) para poder guardar `null`; igual que cualquier otro
  // cambio de este wizard, `guardarCampos` ya anota el antes/después en el
  // historial de la orden sin que haga falta nada extra acá.
  function borrarFechaListo() {
    guardarPasoSimple("listo", { fecha_listo_entrega: null });
  }

  // Mismo botón "Borrar fecha" de arriba, extendido a los demás pasos de
  // fecha del Seguimiento (feedback en vivo, 29-sep-2026, pedido
  // explícito: "permite poder borrar la fecha, por si acaso es necesario
  // echar para atras un paso") -- cada uno usa `guardarPasoSimple`
  // directo, igual que `borrarFechaListo`, para poder guardar `null` sin
  // pasar por la validación normal del paso (que exige una fecha).
  function borrarEnvioReparacion() {
    guardarPasoSimple("envio_reparacion", { fecha_envio: null, envio_a: null });
  }
  function borrarEnvioHidrostatica() {
    guardarPasoSimple("envio_hidrostatica", { fecha_envio_hidrostatica: null });
  }
  function borrarRetorno() {
    guardarPasoSimple("retorno", { fecha_retorno_tienda: null, inspeccion_visual_realizada: false });
  }
  function borrarVerificado() {
    guardarPasoSimple("verificado", { verificado_por: null });
  }

  function guardarVerificado() {
    // Guarda de más (28-sep-2026, item 13) -- en el flujo normal este paso
    // ni se puede abrir sin `verificadoDesbloqueado`, pero por si acaso.
    if (!ordenLocal.fecha_listo_entrega) {
      setErroresPaso((e) => ({ ...e, verificado: "Falta la fecha de listo para entrega." }));
      return;
    }
    guardarPasoSimple("verificado", { verificado_por: draftDe("verificado", "") || null });
  }

  // ---------------------------------------------------------------
  // Handlers de "Editar" con nombre propio (antes eran arrow functions
  // inline en cada PasoWizard) -- se necesitaban con nombre para poder
  // reutilizarlos también desde el botón "volver" (ver más abajo),
  // pedido explícito, 28-sep-2026: "quiero agregar un boton de regresar
  // aqui en alguna parte, para cuando se ponga algun seguimiento. hoy en
  // dia uno le da a guardar en un paso del seguimiento y se abre el otro
  // y se queda ahi" -- cada paso se desbloquea y se abre solo al guardar
  // el anterior, sin manera rápida de regresar a corregirlo salvo el link
  // chiquito de "Editar" del paso ya hecho, más arriba en la pantalla.
  // ---------------------------------------------------------------
  function editarEnvioReparacion() {
    abrirEdicion("envio_reparacion", ordenLocal.fecha_envio);
  }
  function editarEnvioHidrostatica() {
    abrirEdicion("envio_hidrostatica", ordenLocal.fecha_envio_hidrostatica);
  }
  function editarRetorno() {
    abrirEdicion("retorno", ordenLocal.fecha_retorno_tienda);
  }
  function editarInspeccion() {
    abrirEdicion("inspeccion", !!ordenLocal.inspeccion_visual_realizada);
  }
  function editarListo() {
    abrirEdicion("listo", ordenLocal.fecha_listo_entrega);
  }
  function editarVerificado() {
    abrirEdicion("verificado", ordenLocal.verificado_por);
  }

  // ---------------------------------------------------------------
  // Notificaciones al cliente -- lista que se sigue llenando de a una,
  // ya no gatea "Fecha de entrega al cliente" (item 32).
  // ---------------------------------------------------------------
  const notificaciones = ordenLocal.notificaciones_cliente;
  const [agregandoNotif, setAgregandoNotif] = useState(false);
  const [notifFecha, setNotifFecha] = useState(hoyISO());
  const [notifMedio, setNotifMedio] = useState(MEDIOS_NOTIFICACION[0]);
  const [notifNotas, setNotifNotas] = useState("");
  const [guardandoNotif, setGuardandoNotif] = useState(false);
  const [errorNotif, setErrorNotif] = useState("");

  async function agregarNotificacion() {
    if (!notifFecha) return;
    // No tiene sentido notificar al cliente antes de que el equipo esté
    // listo para entrega (28-sep-2026, pedido explícito: "que no permita
    // poner fecha de notificacion anterior a la fecha de listo de
    // entrega, no hace sentido") -- mismo patrón que la validación de
    // fecha de entrega vs. fecha de ingreso, más arriba. Notificaciones ya
    // guardadas de antes de esta validación no se tocan.
    if (ordenLocal.fecha_listo_entrega && notifFecha < ordenLocal.fecha_listo_entrega) {
      setErrorNotif("No puede ser anterior a la fecha de listo para entrega.");
      return;
    }
    const listaNueva = [...notificaciones, { fecha: notifFecha, medio: notifMedio, notas: notifNotas.trim() || null }];
    setGuardandoNotif(true);
    setErrorNotif("");
    try {
      await guardarCampos({ notificaciones_cliente: listaNueva, fecha_notificacion_cliente: listaNueva[listaNueva.length - 1].fecha });
      setAgregandoNotif(false);
      setNotifFecha(hoyISO());
      setNotifMedio(MEDIOS_NOTIFICACION[0]);
      setNotifNotas("");
    } catch (e) {
      setErrorNotif(mensajeError(e));
    } finally {
      setGuardandoNotif(false);
    }
  }

  async function quitarNotificacion(i) {
    const listaNueva = notificaciones.filter((_, idx) => idx !== i);
    setGuardandoNotif(true);
    setErrorNotif("");
    try {
      await guardarCampos({
        notificaciones_cliente: listaNueva,
        fecha_notificacion_cliente: listaNueva.length > 0 ? listaNueva[listaNueva.length - 1].fecha : null,
      });
    } catch (e) {
      setErrorNotif(mensajeError(e));
    } finally {
      setGuardandoNotif(false);
    }
  }

  // ---------------------------------------------------------------
  // Cierre de la orden (Fecha de entrega al cliente + Nombre de quien
  // recibe + Factura de repuesto o servicio, unidos en un solo paso --
  // item 43, pedido explícito: "que estas secciones sean obligatorias de
  // llenar" -- no se puede cerrar la orden sin los tres datos, ni sin
  // Repuestos utilizados ya puestos, aunque sea "Ninguno").
  // ---------------------------------------------------------------
  const [draftEntrega, setDraftEntrega] = useState(ordenLocal.fecha_entrega_cliente || hoyISO());
  const [draftRecibe, setDraftRecibe] = useState(ordenLocal.nombre_recibe || "");
  // V32: si la orden tiene No. de cotización, la Factura sale ya escrita
  // con ese número (se puede cambiar).
  // V140 (maqueta V182, "3"): ya no viene llena con la cotización (si nadie la
  // cambiaba, la orden quedaba cerrada con el número de la cotización).
  const [draftFactura, setDraftFactura] = useState(ordenLocal.factura || "");
  const [cierreEditando, setCierreEditando] = useState(false);
  const [guardandoCierre, setGuardandoCierre] = useState(false);
  const [erroresCierre, setErroresCierre] = useState({});
  // Confirmar cierre sin "Códigos a cobrar" (item 7.1, pedido explícito:
  // "permitir cerrar con esta seccion vacia, pero avisar al guardar en
  // vez de bloquear") -- ya no es un error que impida guardar; solo pide
  // un segundo click de confirmación cuando la lista está vacía.
  const [confirmandoCierreSinCodigos, setConfirmandoCierreSinCodigos] = useState(false);

  function abrirEdicionCierre() {
    setDraftEntrega(ordenLocal.fecha_entrega_cliente || "");
    setDraftRecibe(ordenLocal.nombre_recibe || "");
    setDraftFactura(ordenLocal.factura || "");
    setErroresCierre({});
    setConfirmandoCierreSinCodigos(false);
    setCierreEditando(true);
  }

  function cancelarConfirmacionCierre() {
    setConfirmandoCierreSinCodigos(false);
  }

  async function guardarCierre() {
    const errores = {};
    if (!draftEntrega) errores.entrega = "Indica la fecha de entrega al cliente.";
    // No tiene sentido entregar antes de que la orden haya ingresado, ni
    // antes de que el equipo estuviera listo, ni antes de haber avisado
    // al cliente (28-sep-2026, pedidos explícitos seguidos: "que no
    // permita poner fecha de entrega anterior a la fecha de ingreso, no
    // hace sentido" / "no permitir poner fecha de cierre anterior a
    // fecha de notificacion o fecha de lista para entrega") -- mismo
    // patrón que ya usan envío a reparación/hidrostática más arriba.
    else if (draftEntrega < orden.fecha) errores.entrega = "No puede ser anterior a la fecha de ingreso de la orden.";
    else if (ordenLocal.fecha_listo_entrega && draftEntrega < ordenLocal.fecha_listo_entrega)
      errores.entrega = "No puede ser anterior a la fecha de listo para entrega.";
    else if (ordenLocal.fecha_notificacion_cliente && draftEntrega < ordenLocal.fecha_notificacion_cliente)
      errores.entrega = "No puede ser anterior a la fecha de notificación al cliente.";
    if (!draftRecibe.trim()) errores.recibe = "Indica el nombre de quien recibe.";
    if (!draftFactura.trim()) errores.factura = "Indica la factura de repuesto o servicio.";
    // V140 (maqueta V182, "3"): no deja cerrar con el No. de la cotización ni con
    // algo que no sea un No. de factura (la misma regla de Conciliación).
    else if (!facturaValida(draftFactura, ordenLocal.cotizacion))
      errores.factura =
        ordenLocal.cotizacion && draftFactura.trim().toUpperCase() === String(ordenLocal.cotizacion).trim().toUpperCase()
          ? "Ese es el No. de la cotización. Pon el No. de la factura de ADM."
          : motivoNoConciliable({ factura: draftFactura, cotizacion: ordenLocal.cotizacion }) || "Pon el No. de la factura de ADM.";
    if (Object.keys(errores).length > 0) {
      setErroresCierre(errores);
      return;
    }
    if (repuestos.length === 0 && !confirmandoCierreSinCodigos) {
      setErroresCierre({});
      setConfirmandoCierreSinCodigos(true);
      return;
    }
    setGuardandoCierre(true);
    setErroresCierre({});
    try {
      await guardarCampos({
        fecha_entrega_cliente: draftEntrega,
        nombre_recibe: draftRecibe.trim(),
        factura: draftFactura.trim(),
      });
      setCierreEditando(false);
      setConfirmandoCierreSinCodigos(false);
      // Al cerrar la orden, ir directo a la ficha (item 7.3, pedido
      // explícito) -- antes se quedaba en este mismo wizard, que ya no
      // tiene nada más que hacer con la orden Entregada.
      router.push(`/app-clientes/ordenes/${orden.id}`);
    } catch (e) {
      setErroresCierre({ general: mensajeError(e) });
      setConfirmandoCierreSinCodigos(false);
    } finally {
      setGuardandoCierre(false);
    }
  }

  // ---------------------------------------------------------------
  // Notas del técnico sobre el regulador -- texto libre, siempre
  // disponible dentro del Seguimiento (bloqueado durante un Hold junto
  // con todo lo demás), sin gatear nada.
  // ---------------------------------------------------------------
  const [notasTecnico, setNotasTecnico] = useState(orden.notas_tecnico_regulador || "");
  const [guardandoNotas, setGuardandoNotas] = useState(false);
  const [errorNotas, setErrorNotas] = useState("");
  const notasSinGuardar = notasTecnico.trim() !== (ordenLocal.notas_tecnico_regulador || "");

  // Al guardar, vuelve a la ficha de la orden (28-sep-2026, pedido
  // explícito: "no se supone que debe de llevarme para atras?" -- antes
  // se quedaba en este mismo wizard sin ninguna confirmación visible,
  // lo que se sentía igual que si el botón no hiciera nada; se prefirió
  // esto en vez de un simple mensaje de "Guardado" en el mismo lugar).
  // Mismo patrón ya usado al cerrar la orden (guardarCierre, arriba).
  //
  // Ahora es el botón "Regresar a ficha de orden" (item 12): si no hay
  // texto sin guardar, regresa directo sin llamar a guardarCampos -- así no
  // queda una "edición" vacía anotada en el historial cada vez que alguien
  // solo quiere volver.
  async function guardarNotasTecnico() {
    if (!notasSinGuardar) {
      router.push(`/app-clientes/ordenes/${orden.id}`);
      return;
    }
    setGuardandoNotas(true);
    setErrorNotas("");
    try {
      await guardarCampos({ notas_tecnico_regulador: notasTecnico.trim() || null });
      router.push(`/app-clientes/ordenes/${orden.id}`);
    } catch (e) {
      setErrorNotas(mensajeError(e));
    } finally {
      setGuardandoNotas(false);
    }
  }

  // ---------------------------------------------------------------
  // A qué paso "volver" desde cada paso de la cadena (28-sep-2026, pedido
  // explícito, ver los handlers editarXxx más arriba) -- solo se ofrece
  // cuando de verdad hay un paso anterior que causó el auto-avance:
  // "Fecha de envío" no cuenta (nunca está bloqueado, es un punto de
  // partida, no algo que se abra solo). Si el servicio es reparación Y
  // prueba hidrostática a la vez, se ofrece volver al de hidrostática
  // (el que aparece justo arriba de "Fecha de retorno" en la pantalla).
  // "Verificado por" respeta el mismo permiso que ya gatea su "Editar"
  // (puedeVerificar) -- si no, no se ofrece el atajo desde "Cierre".
  // ---------------------------------------------------------------
  const pasoAnteriorRetorno = esHidrostatica
    ? { label: "la fecha de envío a prueba hidrostática", onVolver: editarEnvioHidrostatica }
    : esReparacion
      ? { label: "la fecha de envío a taller o proveedor", onVolver: editarEnvioReparacion }
      : null;
  // "← Volver a la fecha de retorno a tienda" en el paso de "Listo para
  // entrega" -- quitado (feedback en vivo, 29-sep-2026, pedido explícito
  // con captura: "borrar 'volver a la fecha de retorno a tienda'"). El
  // paso "Retorno" sigue teniendo su propio "Editar" arriba si hace falta
  // corregirlo.
  const pasoAnteriorListo = null;
  const pasoAnteriorVerificado = { label: "la fecha de listo para entrega", onVolver: editarListo };
  // "← Volver a verificado por" ya se había quitado antes (28-sep-2026,
  // item 12). "← Volver a la fecha de listo para entrega" en Cierre de la
  // orden -- quitado también ahora (feedback en vivo, 29-sep-2026, pedido
  // explícito con captura: "borrar 'volver a la fecha de listo para
  // entrega'"). El paso "Listo para entrega" sigue teniendo su propio
  // "Editar" arriba si hace falta corregirlo.
  const pasoAnteriorCierre = null;

  return (
    <div className="card">
      {/* "Regresar a ficha de orden" arriba de todo, primero, con "Poner en
          Hold" al lado (feedback en vivo, 29-sep-2026, pedidos explícitos:
          "pon boton de regresar ficha arriba de primero y 'poner en hold'
          al lado" / "encima del hold ponme boton de 'regresar a ficha de
          orden'") -- antes la única forma de volver desde este wizard era
          el "← Volver" genérico del encabezado de la página, arriba del
          todo de todo; con Seguimiento completo esto puede quedar lejos de
          donde se está trabajando. **Nota (30-sep-2026):** ahora es un
          botón (antes un Link estático) que llama a guardarNotasTecnico --
          guarda la nota del técnico sobre el regulador si quedó algo sin
          guardar, y siempre navega a la ficha -- mismo comportamiento que
          tenían los botones "Guardar"/"Regresar a ficha de orden" que
          vivían junto a esa nota, ya quitados de ahí (pedido explícito:
          "no pintan nada ahi porque ya pusimos boton de regresar arriba"). */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <button
          type="button"
          className="btn secondary"
          onClick={guardarNotasTecnico}
          disabled={guardandoNotas}
          style={{ marginTop: 0, width: "auto" }}
        >
          {guardandoNotas ? "Guardando..." : "← Regresar a ficha de orden"}
        </button>
        {!hold && (
          // V33 (pedido explícito: "cambiémosle el color al botón de poner en
          // hold... algo que llame la atención pero que sea suave" → "rojo",
          // opción B de la maqueta): rojo suave, con el ícono de pausa.
          <button type="button" className="btn secondary btn-hold" onClick={abrirHoldModal} style={{ marginTop: 0, width: "auto" }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ marginRight: 6, verticalAlign: -2 }}>
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
            Poner en Hold
          </button>
        )}
      </div>
      {/* Hold (item 33) -- sin Hold activo: nada más que mostrar acá, el
          botón de arriba ya cubre "Poner en Hold". Con Hold activo: caja
          destacada con la consulta + la decisión del cliente que lo
          resuelve. */}
      {hold && (
        <>
          <div style={{ background: "var(--error-fondo)", border: "2px solid var(--rojo)", borderRadius: 10, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              {/* "Orden en hold" en vez de solo "En hold", un poco más
                  grande (feedback en vivo, 29-sep-2026, pedido explícito:
                  ver la misma nota en ordenes/[id]/page.js). */}
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--rojo)", textTransform: "uppercase", letterSpacing: 0.3 }}>
                Orden en hold — {labelTipoHold(hold)}
              </div>
              {/* Editar un Hold ya creado (item 6, pedido explícito: "pon
                  el permiso en administración") -- gateado por
                  equipos_clientes_editar_hold. */}
              {puedeEditarHold && (
                <button
                  type="button"
                  onClick={abrirEditarHold}
                  style={{ border: "none", background: "none", color: "var(--rojo)", fontWeight: 700, fontSize: 11.5, cursor: "pointer", flexShrink: 0 }}
                >
                  Editar
                </button>
              )}
            </div>
            <div className="hint-text" style={{ marginTop: 8 }}>
              Desde el {formatFechaDDMMAAAADeDate(hold.fecha_inicio)} ({diasEnHold(hold)} día{diasEnHold(hold) === 1 ? "" : "s"} en Hold). Pon lo que contestó el cliente en cada
              punto (Sí, No o un comentario). Si todavía falta alguno, la orden sigue en Hold.
            </div>

            <div style={{ marginTop: 6 }}>
              {consultasDe(hold).map((c, i) => (
                <div key={i} className="hold-resp">
                  <div className="hold-resp-t">
                    <span className="hold-cons-n">{i + 1}</span>
                    <span>{c.texto}</span>
                  </div>
                  <div className="hold-resp-bt">
                    {[
                      ["si", "Sí"],
                      ["no", "No"],
                    ].map(([v, t]) => (
                      <button
                        key={v}
                        type="button"
                        className={respuestasHold[i]?.respuesta === v ? "btn btn-primary" : "btn secondary"}
                        onClick={() => setRespuesta(i, { respuesta: respuestasHold[i]?.respuesta === v ? null : v })}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={respuestasHold[i]?.comentario || ""}
                    onChange={(e) => setRespuesta(i, { comentario: e.target.value })}
                    placeholder="Comentario"
                  />
                </div>
              ))}
              <button
                type="button"
                className={denegado.clase("resolverHold", "btn secondary")}
                onClick={guardarRespuestasHold}
                disabled={guardandoHold}
                style={{ marginTop: 10, width: "auto" }}
              >
                {guardandoHold
                  ? "Guardando..."
                  : respuestasHold.every((r) => r.respuesta || String(r.comentario || "").trim())
                  ? "Guardar respuestas y salir de Hold"
                  : "Guardar respuestas"}
              </button>
              {holdError && <div className="error-msg">⚠ {holdError}</div>}
            </div>
          </div>
          <div className="hint-text" style={{ textAlign: "center", padding: "6px 4px" }}>
            Todo lo demás queda bloqueado hasta resolver el Hold — excepto Códigos a cobrar, abajo.
          </div>
        </>
      )}

      {holdModalAbierto && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) cerrarHoldModal(); }}>
          <div className="modal-panel">
            <div className="modal-title">{holdEditando ? "Editar Hold" : "Poner en Hold"}</div>

            {confirmandoHold ? (
              <>
                {/* Confirmación (item 6.1, pedido explícito: "agrega
                    confirmacion cuando se ponga en hold") -- resumen antes
                    de guardar de verdad, para crear o editar. */}
                <div className="hint-text" style={{ marginTop: 14 }}>
                  {holdEditando ? "Vas a guardar estos cambios en el Hold:" : "Vas a poner esta orden en Hold:"}
                </div>
                <div style={{ marginTop: 8, padding: 10, background: "var(--superficie-suave)", borderRadius: 8, fontSize: 14 }}>
                  <ol style={{ margin: 0, paddingLeft: 20 }}>
                    {consultasLimpias.map((t, i) => (
                      <li key={i} style={{ marginBottom: 4 }}>
                        {t}
                      </li>
                    ))}
                  </ol>
                </div>
                {holdError && <div className="error-msg">⚠ {holdError}</div>}
                <div className="modal-actions">
                  <button className="btn secondary" type="button" onClick={() => setConfirmandoHold(false)} disabled={guardandoHold}>
                    Volver
                  </button>
                  <button className="btn btn-primary" type="button" onClick={confirmarHold} disabled={guardandoHold}>
                    {guardandoHold ? "Guardando..." : holdEditando ? "Guardar cambios" : "Confirmar Hold"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <label style={{ marginTop: 14 }}>
                  Consultas para el cliente <span className="req">*</span>
                </label>
                <div className="hint-text" style={{ margin: "0 0 8px" }}>
                  Una consulta por punto. El cliente contesta cada una por separado.
                </div>
                {consultasHold.map((t, i) => (
                  <div key={i} className="hold-modal-fila">
                    <span className="hold-cons-n">{i + 1}</span>
                    <input
                      type="text"
                      value={t}
                      onChange={(e) => setConsultasHold(consultasHold.map((x, j) => (j === i ? e.target.value : x)))}
                      placeholder="Qué hay que consultarle al cliente"
                      autoFocus={i === consultasHold.length - 1}
                    />
                    {consultasHold.length > 1 && (
                      <button type="button" className="hold-modal-quitar" onClick={() => setConsultasHold(consultasHold.filter((_, j) => j !== i))}>
                        Quitar
                      </button>
                    )}
                  </div>
                ))}
                <button type="button" className="btn secondary" style={{ width: "auto", marginTop: 0, padding: "8px 12px" }} onClick={() => setConsultasHold([...consultasHold, ""])}>
                  + Agregar otra consulta
                </button>

                {/* V49 (nota: "Quita la sección de poner código de la pieza"). Los
                    Holds viejos que tenían código lo siguen enseñando. */}

                {holdError && <div className="error-msg">⚠ {holdError}</div>}

                <div className="modal-actions">
                  <button className="btn secondary" type="button" onClick={cerrarHoldModal} disabled={guardandoHold}>
                    Cancelar
                  </button>
                  <button className="btn btn-primary" type="button" onClick={confirmarHold} disabled={guardandoHold}>
                    Continuar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Historial de Holds resueltos (item 41, pedido explícito) --
          visible siempre que haya al menos uno, con o sin un Hold activo
          en este momento. */}
      {ordenLocal.holds.some((h) => !h.activo) && (
        <div style={{ marginTop: 14 }}>
          <div className="section-title" style={{ marginTop: 0, marginBottom: 6, fontSize: 12.5 }}>
            Holds resueltos
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {ordenLocal.holds
              .filter((h) => !h.activo)
              .map((h) => (
                <div key={h.id} style={{ fontSize: 12.5, padding: "8px 10px", background: "var(--superficie-suave)", borderRadius: 8 }}>
                  <div style={{ fontWeight: 600 }}>
                    {labelTipoHold(h)} · {formatFechaDDMMAAAADeDate(h.fecha_inicio)} → {formatFechaDDMMAAAADeDate(h.fecha_resolucion)}
                  </div>
                  <HoldConsultas hold={h} chico />
                </div>
              ))}
          </div>
        </div>
      )}

      {/* V38 -- Informe de mantenimiento de los reguladores, a la vista. */}
      {faltaInforme && borradorInforme && (
        <InformeIncompleto
          borrador={borradorInforme}
          extra={esTecnico ? " Sin el informe terminado no se puede poner listo." : ""}
          style={{ marginTop: 16 }}
        >
          {puedeVerInforme && (
            <a href={`/app-clientes/ordenes/${orden.id}/informe?from=actualizar`}>
              <button type="button" className="btn btn-primary" style={{ marginTop: 10, width: "auto" }}>
                Seguir llenando el informe
              </button>
            </a>
          )}
        </InformeIncompleto>
      )}
      {esRegulador && !(faltaInforme && borradorInforme) && (
        <div
          style={{
            marginTop: 16,
            borderRadius: 10,
            padding: 12,
            border: `2px solid ${tieneInforme ? "var(--exito-borde)" : "var(--error-borde)"}`,
            background: tieneInforme ? "var(--exito-fondo)" : "var(--error-fondo)",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 800, color: tieneInforme ? "var(--verde)" : "var(--rojo)" }}>
            INFORME DE MANTENIMIENTO
          </div>
          {tieneInforme ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--verde)" }}>✓ Informe listo</span>
              {puedeVerInforme && (
                <a
                  href={`/app-clientes/ordenes/${orden.id}/informe?from=actualizar`}
                  style={{ fontSize: 13, fontWeight: 700, color: "var(--azul-claro)", textDecoration: "none" }}
                >
                  Ver o cambiar
                </a>
              )}
            </div>
          ) : (
            <>
              <div style={{ fontSize: 14, margin: "4px 0 8px" }}>
                Todavía no se ha hecho.
                {esTecnico ? " Sin el informe no se puede poner listo." : ""}
              </div>
              {puedeVerInforme && (
                <a href={`/app-clientes/ordenes/${orden.id}/informe?from=actualizar`}>
                  <button type="button" className="btn btn-primary" style={{ marginTop: 0, width: "auto" }}>
                    Llenar el informe
                  </button>
                </a>
              )}
            </>
          )}
        </div>
      )}

      {/* "Códigos a cobrar" -- siempre disponible (item 31), con o sin
          Hold activo. Renombrado de "Repuestos utilizados" (feedback
          sobre v40, pedido explícito: "pon 'códigos a cobrar'"). La
          etiqueta "Siempre disponible" se quitó (pedido explícito) --
          quedaba redundante ahora que ya no bloquea el cierre. */}
      <div
        style={{
          marginTop: 16,
          background: "var(--superficie-suave)",
          border: "2px solid var(--azul-claro)",
          borderRadius: 10,
          padding: 14,
        }}
      >
        {/* V32: la letra chica "Si no se usó ninguno..." pasa al botón ⓘ. */}
        <ConInfo texto="Si no se usó ninguno, puedes dejarlo vacío -- se pedirá confirmar al cerrar la orden.">
          <label style={{ margin: 0, fontWeight: 700, color: "var(--azul-claro)" }}>CÓDIGOS A COBRAR</label>
        </ConInfo>
        {repuestos.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8, marginBottom: 10 }}>
            {repuestos.map((r, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5 }}>
                <span>
                  {r.nombre}
                  {r.origen === "autorizado" && (
                    <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: "var(--azul-claro)" }}>(autorizado)</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => quitarRepuesto(i)}
                  disabled={guardandoRepuestos}
                  style={{ background: "none", border: "none", color: "var(--rojo)", cursor: "pointer", fontSize: 12.5, padding: 0 }}
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input
            type="text"
            value={nuevoRepuesto}
            onChange={(e) => {
              setNuevoRepuesto(e.target.value);
              setErrorCodigoNoRegistrado("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                agregarRepuesto();
              }
            }}
            placeholder="Escribe el código o la descripción"
            style={{ marginTop: 0 }}
            list="piezas-catalogo"
            disabled={guardandoRepuestos}
          />
          <button
            type="button"
            className="btn secondary"
            onClick={agregarRepuesto}
            disabled={guardandoRepuestos}
            style={{ marginTop: 0, width: "auto" }}
          >
            {guardandoRepuestos ? "..." : "+ Agregar"}
          </button>
        </div>
        <datalist id="piezas-catalogo">
          {/* Código + descripción juntos, igual que se ven en Base de
              datos > Códigos a cobrar (feedback en vivo, 29-sep-2026,
              pedido explícito: "que aparezca el codigo y la descripcion
              juntas, no solo la descripcion") -- antes el `value` de cada
              sugerencia era solo `p.nombre`; ahora, para los códigos que sí
              tienen `codigo`, el valor que se inserta al elegir la
              sugerencia ya viene como "código · nombre". Los que no tienen
              código (cargados antes de que el campo fuera obligatorio)
              siguen mostrando solo el nombre, como siempre.
              v56: filtrado por tipos_equipo (pedido explícito: "que en
              seguimiento, dependiendo del equipo que sea, que solo
              aparezcan los codigos correspondiente") -- si el código tiene
              tipos_equipo asignado, solo se muestra cuando el tipo de
              equipo de la orden está en esa lista. Códigos sin
              tipos_equipo (null o vacío) siguen apareciendo para todos. */}
          {piezasPermitidas.map((p) => (
            <option key={p.id} value={etiquetaPieza(p)} />
          ))}
        </datalist>
        {errorCodigoNoRegistrado && (
          <div className="error-box" style={{ marginTop: 8 }}>
            {errorCodigoNoRegistrado}
          </div>
        )}
        {errorRepuestos && <div className="error-msg">⚠ {errorRepuestos}</div>}
      </div>

      {/* V32 -- No. de cotización (ver guardarCotizacion arriba). V38: no al técnico. */}
      {!esTecnico && (
      <div style={{ marginTop: 10 }}>
        {cotizacionModo === "editar" ? (
          <div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="text"
                value={draftCotizacion}
                onChange={(e) => {
                  setDraftCotizacion(e.target.value);
                  setErrorCotizacion("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    guardarCotizacion(draftCotizacion);
                  }
                }}
                placeholder="No. de cotización"
                autoFocus
                disabled={guardandoCotizacion}
                style={{ marginTop: 0 }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => guardarCotizacion(draftCotizacion)}
                disabled={guardandoCotizacion}
                style={{ marginTop: 0, width: "auto" }}
              >
                {guardandoCotizacion ? "..." : "Guardar"}
              </button>
              <button
                type="button"
                onClick={() => setCotizacionModo(null)}
                disabled={guardandoCotizacion}
                style={{ background: "none", border: "none", color: "var(--texto-suave)", cursor: "pointer", fontSize: 12.5, padding: 0, whiteSpace: "nowrap" }}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : ordenLocal.cotizacion ? (
          <div style={{ fontSize: 13.5, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span>
              Cotización: <b>{ordenLocal.cotizacion}</b>
            </span>
            <button
              type="button"
              onClick={abrirCotizacion}
              style={{ background: "none", border: "none", color: "var(--azul-claro)", cursor: "pointer", fontSize: 12.5, fontWeight: 600, padding: 0 }}
            >
              Editar
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorCotizacion("");
                setCotizacionModo("quitar");
              }}
              style={{ background: "none", border: "none", color: "var(--rojo)", cursor: "pointer", fontSize: 12.5, padding: 0 }}
            >
              Quitar
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={abrirCotizacion}
            style={{ background: "none", border: "none", color: "var(--azul-claro)", cursor: "pointer", fontSize: 13, fontWeight: 600, padding: 0 }}
          >
            + Agregar No. de cotización
          </button>
        )}
        {errorCotizacion && cotizacionModo !== "quitar" && <div className="error-msg">⚠ {errorCotizacion}</div>}
      </div>
      )}

      {cotizacionModo === "quitar" && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !guardandoCotizacion) setCotizacionModo(null);
          }}
        >
          <div className="modal-panel">
            <div className="modal-title">¿Quitar la cotización {ordenLocal.cotizacion}?</div>
            <div style={{ fontSize: 13, marginTop: 6, color: "var(--texto-suave)" }}>
              Queda anotado en la bitácora de la orden.
            </div>
            {errorCotizacion && <div className="error-msg">⚠ {errorCotizacion}</div>}
            <div className="modal-actions">
              <button className="btn secondary" type="button" onClick={() => setCotizacionModo(null)} disabled={guardandoCotizacion}>
                Cancelar
              </button>
              <button className="btn danger" type="button" onClick={() => guardarCotizacion("")} disabled={guardandoCotizacion}>
                {guardandoCotizacion ? "Quitando..." : "Quitar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {repuestoAEliminar !== null && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) cancelarEliminarRepuesto(); }}>
          <div className="modal-panel">
            <div className="modal-title">Quitar repuesto autorizado</div>
            <div className={motivoEliminarError ? "field-error" : ""}>
              <label style={{ marginTop: 14 }}>
                Motivo <span className="req">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Por qué se quita este repuesto autorizado"
                value={motivoEliminarRepuesto}
                onChange={(e) => {
                  setMotivoEliminarRepuesto(e.target.value);
                  if (motivoEliminarError && e.target.value.trim()) setMotivoEliminarError(false);
                }}
                autoFocus
              />
              {motivoEliminarError && <div className="error-msg">⚠ Este campo es obligatorio</div>}
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={cancelarEliminarRepuesto} type="button">
                Cancelar
              </button>
              <button className="btn danger" onClick={confirmarEliminarRepuestoAutorizado} type="button">
                Quitar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Con Hold activo, todo lo demás queda bloqueado (item 31). */}
      {hold ? (
        <div style={{ textAlign: "center", fontSize: 12.5, color: "var(--texto-suave)", padding: "10px 0 2px" }}>
          — Seguimiento bloqueado mientras la orden está en Hold —
        </div>
      ) : (
        <>
          {/* Seguimiento colapsado por default (28-sep-2026, pedido
              explícito: "pon que por default no se vea la parte de llenar
              el seguimiento, que uno tenga que darle click") -- antes se
              veía siempre expandido de una vez al entrar a la pantalla;
              mismo patrón de acordeón que "Ver mi actividad" (Mi Perfil). */}
          {/* V38: el técnico solo llena una cosa (la fecha de listo), así
              que no le sale el botón "Seguimiento" (pedido explícito:
              "puedes quitar lo que dice 'seguimiento', al final solo tendrá
              que llenar una cosa"). */}
          {!esTecnico && (
          <button
            type="button"
            className="btn secondary"
            style={{ width: "100%", justifyContent: "space-between", display: "flex", marginTop: 16 }}
            onClick={() => setSeguimientoAbierto((v) => !v)}
          >
            <span>Seguimiento</span>
            <span style={{ transform: seguimientoAbierto ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}>▾</span>
          </button>
          )}

          {(seguimientoAbierto || esTecnico) && (
            <>
          {esReparacion && !esTecnico && (
            <div style={{ marginTop: 6, marginBottom: 4 }}>
              <label className="check-label" style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={trabajadoEnTienda}
                  disabled={guardandoPaso === "reparacion_en_tienda"}
                  onChange={(e) => guardarPasoSimple("reparacion_en_tienda", { reparacion_en_tienda: e.target.checked })}
                  style={{ width: "auto" }}
                />
                Se trabajó en tienda, no fue necesario enviarlo a taller
              </label>
              {erroresPaso.reparacion_en_tienda && <div className="error-box" style={{ marginTop: 6 }}>{erroresPaso.reparacion_en_tienda}</div>}
            </div>
          )}
          {esReparacion && !trabajadoEnTienda && !esTecnico && (
            <PasoWizard
              id="envio_reparacion"
              label="Fecha de envío a taller o proveedor"
              locked={false}
              hecho={envioReparacionHecho}
              editando={editando === "envio_reparacion"}
              onEditar={editarEnvioReparacion}
              preview={formatFechaDDMMAAAADeDate(ordenLocal.fecha_envio)}
              guardando={guardandoPaso === "envio_reparacion"}
              error={erroresPaso.envio_reparacion}
              onGuardar={guardarEnvioReparacion}
              denegado={denegado}
              explicado={explicado}
              suprimido={!envioReparacionHecho && !!editando}
            >
              <input
                type="date"
                value={draftDe("envio_reparacion", ordenLocal.fecha_envio || hoyISO())}
                onChange={(e) => setDraft("envio_reparacion", e.target.value)}
                style={{ marginTop: 6 }}
              />
              {ordenLocal.fecha_envio && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={borrarEnvioReparacion}
                  disabled={guardandoPaso === "envio_reparacion"}
                  style={{ marginTop: 8, width: "100%" }}
                >
                  Borrar fecha
                </button>
              )}
            </PasoWizard>
          )}

          {esHidrostatica && !esTecnico && (
            <PasoWizard
              id="envio_hidrostatica"
              label="Fecha de envío a prueba hidrostática"
              locked={false}
              hecho={envioHidrostaticaHecho}
              editando={editando === "envio_hidrostatica"}
              onEditar={editarEnvioHidrostatica}
              preview={formatFechaDDMMAAAADeDate(ordenLocal.fecha_envio_hidrostatica)}
              guardando={guardandoPaso === "envio_hidrostatica"}
              error={erroresPaso.envio_hidrostatica}
              onGuardar={guardarEnvioHidrostatica}
              denegado={denegado}
              explicado={explicado}
              suprimido={!envioHidrostaticaHecho && !!editando}
            >
              <input
                type="date"
                value={draftDe("envio_hidrostatica", ordenLocal.fecha_envio_hidrostatica || hoyISO())}
                onChange={(e) => setDraft("envio_hidrostatica", e.target.value)}
                style={{ marginTop: 6 }}
              />
              {ordenLocal.fecha_envio_hidrostatica && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={borrarEnvioHidrostatica}
                  disabled={guardandoPaso === "envio_hidrostatica"}
                  style={{ marginTop: 8, width: "100%" }}
                >
                  Borrar fecha
                </button>
              )}
            </PasoWizard>
          )}

          {muestraRetorno && !esTecnico && (
            <PasoWizard
              id="retorno"
              label="Fecha de retorno a tienda"
              locked={!retornoHecho && !retornoDesbloqueado}
              mensajeBloqueo="Aún no puedes poner la fecha de retorno porque falta la fecha de envío."
              hecho={retornoHecho}
              editando={editando === "retorno"}
              onEditar={editarRetorno}
              preview={formatFechaDDMMAAAADeDate(ordenLocal.fecha_retorno_tienda)}
              guardando={guardandoPaso === "retorno"}
              error={erroresPaso.retorno}
              onGuardar={guardarRetorno}
              denegado={denegado}
              explicado={explicado}
              onClickBloqueado={clickBloqueado}
              pasoAnterior={pasoAnteriorRetorno}
              suprimido={!retornoHecho && !!editando}
            >
              <input
                type="date"
                value={draftDe("retorno", ordenLocal.fecha_retorno_tienda || hoyISO())}
                onChange={(e) => setDraft("retorno", e.target.value)}
                style={{ marginTop: 6 }}
              />
              {ordenLocal.fecha_retorno_tienda && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={borrarRetorno}
                  disabled={guardandoPaso === "retorno"}
                  style={{ marginTop: 8, width: "100%" }}
                >
                  Borrar fecha
                </button>
              )}
            </PasoWizard>
          )}

          {/* V76: "Inspección visual realizada" separado, después del
              retorno a tienda (ver nota más arriba). Solo aplica a
              hidrostática. */}
          {esHidrostatica && !esTecnico && (
            <PasoWizard
              id="inspeccion"
              label="Inspección visual realizada"
              locked={!inspeccionHecho && !inspeccionDesbloqueada}
              mensajeBloqueo="Aún no puedes marcar esto porque falta la fecha de retorno a tienda."
              hecho={inspeccionHecho}
              editando={editando === "inspeccion"}
              onEditar={editarInspeccion}
              preview={inspeccionHecho ? "Sí" : "No"}
              guardando={guardandoPaso === "inspeccion"}
              error={erroresPaso.inspeccion}
              onGuardar={guardarInspeccion}
              denegado={denegado}
              explicado={explicado}
              onClickBloqueado={clickBloqueado}
              suprimido={!inspeccionHecho && !!editando}
            >
              <label className="check-label" style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={drafts.inspeccion !== undefined ? drafts.inspeccion : inspeccionHecho}
                  onChange={(e) => setDraft("inspeccion", e.target.checked)}
                  style={{ width: "auto" }}
                />
                Ya se hizo la inspección visual
              </label>
              {inspeccionHecho && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={borrarInspeccion}
                  disabled={guardandoPaso === "inspeccion"}
                  style={{ marginTop: 8, width: "100%" }}
                >
                  Desmarcar
                </button>
              )}
            </PasoWizard>
          )}

          {/* V38: al Titular y a los administradores solo se les avisa. */}
          {faltaInforme && !esTecnico && !listoHecho && (
            <div className="aviso-box" style={{ marginTop: 10, marginBottom: 0 }}>
              {borradorInforme ? "Ojo: el Informe de mantenimiento de este regulador está incompleto." : "Ojo: este regulador todavía no tiene Informe de mantenimiento."}
            </div>
          )}
          <PasoWizard
            id="listo"
            label="Fecha de listo para entrega"
            locked={!listoHecho && (!listoDesbloqueado || (esTecnico && faltaInforme))}
            mensajeBloqueo={
              esTecnico && faltaInforme && listoDesbloqueado
                ? borradorInforme
                  ? "Primero termina el Informe de mantenimiento (arriba)."
                  : "Primero llena el Informe de mantenimiento (arriba)."
                : esTecnico
                ? "Este equipo salió de la tienda. Se llena cuando vuelva: la tienda pone la fecha de retorno."
                : esHidrostatica && retornoHecho && !inspeccionHecho
                ? "Aún no puedes poner la fecha de listo porque falta la inspección visual."
                : "Aún no puedes poner la fecha de listo porque falta la fecha de retorno a tienda."
            }
            hecho={listoHecho}
            editando={editando === "listo"}
            onEditar={editarListo}
            preview={formatFechaDDMMAAAADeDate(ordenLocal.fecha_listo_entrega)}
            guardando={guardandoPaso === "listo"}
            error={erroresPaso.listo}
            onGuardar={guardarListo}
            denegado={denegado}
            explicado={explicado}
            onClickBloqueado={clickBloqueado}
            pasoAnterior={pasoAnteriorListo}
            labelGuardar={esTecnico ? textoListoTecnico : undefined}
            suprimido={!listoHecho && !!editando}
          >
            <input
              type="date"
              value={draftDe("listo", ordenLocal.fecha_listo_entrega || hoyISO())}
              onChange={(e) => setDraft("listo", e.target.value)}
              style={{ marginTop: 6 }}
            />
            {/* Solo tiene sentido si ya hay una fecha guardada que borrar --
                no aparece la primera vez que se está llenando este paso
                (item 14). */}
            {ordenLocal.fecha_listo_entrega && (
              <button
                type="button"
                className="btn secondary"
                onClick={borrarFechaListo}
                disabled={guardandoPaso === "listo"}
                style={{ marginTop: 8, width: "100%" }}
              >
                Borrar fecha
              </button>
            )}
          </PasoWizard>

          {/* "Verificado por" -- se salta por completo si "Procesos
              órdenes" desmarcó este tipo de equipo (28-sep-2026, pedido
              explícito). Con requiereVerificacion=false, el paso ni se
              muestra -- Notificaciones/Cierre pasan a depender de "listo"
              directamente (ver notifCierreDesbloqueado arriba). */}
          {requiereVerificacion && !esTecnico && (
            <PasoWizard
              id="verificado"
              label="Verificado por"
              locked={!verificadoHecho && (!verificadoDesbloqueado || !puedeVerificar)}
              mensajeBloqueo={
                !verificadoDesbloqueado
                  ? "Aún no puedes verificar porque falta la fecha de listo para entrega."
                  : "Solo el Titular o un Administrador puede llenar esto."
              }
              hecho={verificadoHecho}
              // Sin permiso, el que ya está verificado se ve pero no se puede reabrir.
              onEditar={puedeVerificar ? editarVerificado : null}
              editando={editando === "verificado"}
              preview={ordenLocal.verificado_por}
              guardando={guardandoPaso === "verificado"}
              error={erroresPaso.verificado}
              onGuardar={guardarVerificado}
              denegado={denegado}
              explicado={explicado}
              onClickBloqueado={clickBloqueado}
              pasoAnterior={pasoAnteriorVerificado}
              suprimido={!verificadoHecho && !!editando}
            >
              <select
                value={draftDe("verificado", ordenLocal.verificado_por)}
                onChange={(e) => setDraft("verificado", e.target.value)}
                style={{ marginTop: 6 }}
              >
                <option value="">Sin verificar</option>
                {VERIFICADO_POR.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
              {ordenLocal.verificado_por && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={borrarVerificado}
                  disabled={guardandoPaso === "verificado"}
                  style={{ marginTop: 8, width: "100%" }}
                >
                  Borrar verificación
                </button>
              )}
            </PasoWizard>
          )}

          {/* Notificaciones al cliente -- ya no gatea "Fecha de entrega"
              (item 32); queda en paralelo con el Cierre de la orden, las
              dos disponibles en cuanto está Verificado. Es una lista, no
              un valor único, así que no usa el patrón bloqueado/activo/
              hecho de PasoWizard -- solo su candado cuando corresponde. */}
          {esTecnico ? null : !puedeNotificar ? (
            <PasoBloqueado
              id="notif"
              label="Notificaciones al cliente"
              mensaje={`Avisarle al cliente le toca a la tienda (permiso "Notificaciones al cliente").${
                notificaciones.length > 0
                  ? ` Ya hay ${notificaciones.length} anotada${notificaciones.length === 1 ? "" : "s"}.`
                  : ""
              }`}
              denegado={denegado}
              explicado={explicado}
              onClick={clickBloqueado}
            />
          ) : !notifCierreDesbloqueado ? (
            <PasoBloqueado
              id="notif"
              label="Notificaciones al cliente"
              mensaje={
                requiereVerificacion
                  ? "Aún no puedes agregar una notificación porque falta verificar la orden."
                  : "Aún no puedes agregar una notificación porque falta la fecha de listo para entrega."
              }
              denegado={denegado}
              explicado={explicado}
              onClick={clickBloqueado}
            />
          ) : editando ? (
            // Suprimida mientras se reabrió otro paso con "Editar" (item 6,
            // solo 1 paso abierto a la vez) -- Notificaciones no tiene su
            // propio "hecho" (es una lista), así que se resuelve aparte del
            // resto de PasoWizard.
            <PasoBloqueado
              id="notif"
              label="Notificaciones al cliente"
              mensaje="Termina de editar el paso de arriba para continuar aquí."
              denegado={denegado}
              explicado={explicado}
              onClick={clickBloqueado}
            />
          ) : (
            <div style={{ marginTop: 10, padding: "10px 12px", background: "var(--fondo)", border: "1px solid var(--borde)", borderRadius: 8 }}>
              <label style={{ marginTop: 0, fontSize: 12.5, fontWeight: 700, color: "var(--azul)" }}>Notificaciones al cliente</label>
              {notificaciones.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6, marginBottom: 6 }}>
                  {notificaciones.map((n, i) => (
                    <div key={i} style={{ fontSize: 13.5 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span>{formatFechaDDMMAAAADeDate(n.fecha)} — {n.medio}</span>
                        <button
                          type="button"
                          onClick={() => quitarNotificacion(i)}
                          disabled={guardandoNotif}
                          style={{ background: "none", border: "none", color: "var(--rojo)", cursor: "pointer", fontSize: 12.5, padding: 0 }}
                        >
                          Quitar
                        </button>
                      </div>
                      {n.notas && <div className="hint-text" style={{ marginTop: 0 }}>{n.notas}</div>}
                    </div>
                  ))}
                </div>
              )}
              {!agregandoNotif ? (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setAgregandoNotif(true)}
                  style={{ marginTop: 6, width: "auto" }}
                >
                  + Agregar notificación
                </button>
              ) : (
                <div style={{ marginTop: 6 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <input type="date" value={notifFecha} onChange={(e) => setNotifFecha(e.target.value)} style={{ marginTop: 0, width: "auto" }} />
                    <select value={notifMedio} onChange={(e) => setNotifMedio(e.target.value)} style={{ marginTop: 0, width: "auto" }}>
                      {MEDIOS_NOTIFICACION.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-primary" onClick={agregarNotificacion} disabled={guardandoNotif} style={{ marginTop: 0, width: "auto" }}>
                      {guardandoNotif ? "Guardando..." : "Agregar"}
                    </button>
                    <button type="button" className="btn secondary" onClick={() => setAgregandoNotif(false)} style={{ marginTop: 0, width: "auto" }}>
                      Cancelar
                    </button>
                  </div>
                  <input
                    type="text"
                    value={notifNotas}
                    onChange={(e) => setNotifNotas(e.target.value)}
                    placeholder="Notas (opcional)"
                    style={{ marginTop: 8 }}
                  />
                </div>
              )}
              {errorNotif && <div className="error-msg">⚠ {errorNotif}</div>}
            </div>
          )}

          {/* Cierre de la orden: Fecha de entrega + Nombre de quien
              recibe + Factura, unidos en un solo paso (item 43). */}
          {!esTecnico && (
          <PasoWizard
            id="cierre"
            label="Cierre de la orden"
            locked={!cierreHecho && (!notifCierreDesbloqueado || !puedeCerrar)}
            mensajeBloqueo={
              !puedeCerrar
                ? 'La entrega al cliente la hace la tienda (permiso "Cerrar orden").'
                : requiereVerificacion
                ? "Aún no puedes cerrar la orden porque falta verificarla."
                : "Aún no puedes cerrar la orden porque falta la fecha de listo para entrega."
            }
            hecho={cierreHecho}
            editando={cierreEditando}
            onEditar={puedeCerrar ? abrirEdicionCierre : null}
            preview={
              <>
                Entregado el {formatFechaDDMMAAAADeDate(ordenLocal.fecha_entrega_cliente)}
                {ordenLocal.nombre_recibe && ` a ${ordenLocal.nombre_recibe}`}
                {ordenLocal.factura && ` — Factura: ${ordenLocal.factura}`}
              </>
            }
            guardando={guardandoCierre}
            error={erroresCierre.general}
            onGuardar={guardarCierre}
            labelGuardar={confirmandoCierreSinCodigos ? "Confirmar y cerrar sin códigos a cobrar" : undefined}
            denegado={denegado}
            explicado={explicado}
            onClickBloqueado={clickBloqueado}
            pasoAnterior={pasoAnteriorCierre}
            suprimido={!cierreHecho && !!editando}
          >
            <label style={{ marginTop: 6 }}>
              Fecha de entrega al cliente <span className="req">*</span>
            </label>
            <input type="date" value={draftEntrega} onChange={(e) => setDraftEntrega(e.target.value)} />
            {erroresCierre.entrega && <div className="error-msg">⚠ {erroresCierre.entrega}</div>}

            <label style={{ marginTop: 10 }}>
              Nombre de quien recibe <span className="req">*</span>
            </label>
            <input type="text" value={draftRecibe} onChange={(e) => setDraftRecibe(e.target.value)} />
            {erroresCierre.recibe && <div className="error-msg">⚠ {erroresCierre.recibe}</div>}

            <label style={{ marginTop: 10 }}>
              Factura de repuesto o servicio <span className="req">*</span>
            </label>
            {/* V148 (maqueta V187 "C" y V188, "sí ok"): "Facturar en ADM" al lado
                de donde se escribe el No. de factura (todavía sin funcionar). */}
            <div className="factura-adm factura-adm-cierre">
              <input type="text" value={draftFactura} onChange={(e) => setDraftFactura(e.target.value)} />
              <BotonFacturarADM />
            </div>
            {ordenLocal.cotizacion && (
              <div className="hint-text">Cotización de esta orden: {ordenLocal.cotizacion}. Aquí va el No. de la factura de ADM.</div>
            )}
            {erroresCierre.factura && <div className="error-msg">⚠ {erroresCierre.factura}</div>}

            {/* Advertencia en vez de bloqueo (item 7.1, pedido explícito)
                -- solo aparece si "Códigos a cobrar" está vacío; un
                segundo click en el botón de abajo (ya con otra etiqueta)
                cierra la orden así. */}
            {confirmandoCierreSinCodigos && (
              <div
                style={{
                  marginTop: 10,
                  padding: 10,
                  background: "rgba(196, 130, 33, 0.10)",
                  border: "1px solid #b5691f",
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 600, color: "#b5691f" }}>
                  ⚠ No se indicó ningún código a cobrar para esta orden. Si no se usó ninguno, puedes continuar --
                  o cancela para agregarlo primero.
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={cancelarConfirmacionCierre}
                  style={{ marginTop: 8, width: "auto" }}
                >
                  Cancelar
                </button>
              </div>
            )}
          </PasoWizard>
          )}

          {/* Notas del técnico sobre el regulador -- siempre disponible
              dentro del Seguimiento, sin gatear nada. **Nota (30-sep-2026,
              feedback en vivo, pedido explícito): se quitaron los botones
              "Guardar" y "Regresar a ficha de orden" de acá abajo -- ya no
              pintaban nada ("no pintan nada ahi porque ya pusimos boton de
              regresar arriba") ahora que existe "← Regresar a ficha de
              orden" arriba de todo (item 6 de v48). Ese botón de arriba es
              ahora el que guarda esta nota si quedó algo sin guardar, antes
              de navegar -- mismo comportamiento que tenía el botón de acá
              abajo, ver guardarNotasTecnico más arriba. */}
          <div style={{ marginTop: 16 }}>
            {/* Renombrado a "Nota" (1-oct-2026, pedido explícito: "cambiarla
                a 'nota'. Esto vincularlo con la sección que aparece en
                'formulario' llamada 'observación', y renombrarlo a 'nota'")
                -- mismo campo de siempre (notas_tecnico_regulador), ahora
                también usado para prellenar la "Nota" del Informe de
                mantenimiento la primera vez que se genera, ver
                informeDefault() en lib/informe-mantenimiento.js. */}
            <label htmlFor="notas_tecnico">Nota</label>
            <textarea
              id="notas_tecnico"
              rows={2}
              value={notasTecnico}
              onChange={(e) => setNotasTecnico(e.target.value)}
              /* V52 ("13. ... habría que quitarle el mensaje que tiene porque es
                 como dirigido al cliente"). */
              placeholder="Opcional"
            />
            {errorNotas && <div className="error-box" style={{ marginTop: 8 }}>{errorNotas}</div>}
          </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// Caparazón compartido por los pasos simples del wizard (bloqueado /
// hecho / activo-editando), fiel al mockup aprobado (Main.dc.html).
// Pasos bloqueados NO usan `disabled` -- son clickeables y muestran el
// motivo + una sacudida en vez de no hacer nada (item 45).
function PasoWizard({
  id,
  label,
  locked,
  mensajeBloqueo,
  hecho,
  editando,
  onEditar,
  preview,
  guardando,
  error,
  onGuardar,
  labelGuardar,
  denegado,
  explicado,
  onClickBloqueado,
  pasoAnterior,
  // Paso reabierto con "Editar" en algún otro lugar de la cadena (item 6,
  // feedback en vivo, 29-sep-2026, pedido explícito con captura mostrando
  // 2 pasos abiertos a la vez: "si abro un paso anterior, deberia de
  // cerrarse el otro. Solo debe de estar 1 paso abierto a la vez") -- un
  // paso todavía no hecho normalmente se muestra siempre abierto (es el
  // siguiente de la cadena), pero mientras alguien tenga otro paso
  // reabierto con "Editar" (ver `editando` en el componente de arriba),
  // este se "suprime" -- se ve como pendiente en vez de como una segunda
  // tarjeta abierta al mismo tiempo. Se resuelve solo al guardar o
  // cancelar el paso que se estaba reabriendo.
  suprimido,
  mensajeSuprimido,
  children,
}) {
  if (locked) {
    return (
      <PasoBloqueado
        id={id}
        label={label}
        mensaje={mensajeBloqueo}
        denegado={denegado}
        explicado={explicado}
        onClick={onClickBloqueado || ((pid) => denegado.denegar(pid))}
      />
    );
  }

  if (hecho && !editando) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "10px 12px",
          marginTop: 10,
          background: "var(--fondo)",
          border: "1px solid var(--borde)",
          borderRadius: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span style={{ color: "var(--verde)", flexShrink: 0 }}>
            <IconCheck size={15} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11.5, color: "var(--texto-suave)" }}>{label}</div>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{preview}</div>
          </div>
        </div>
        {onEditar && (
          <button type="button" onClick={onEditar} style={{ border: "none", background: "none", color: "var(--azul-claro)", fontWeight: 700, fontSize: 12, flexShrink: 0, cursor: "pointer" }}>
            Editar
          </button>
        )}
      </div>
    );
  }

  if (suprimido) {
    return (
      <PasoBloqueado
        id={id}
        label={label}
        mensaje={mensajeSuprimido || "Termina de editar el paso de arriba para continuar aquí."}
        denegado={denegado}
        explicado={explicado}
        onClick={onClickBloqueado || ((pid) => denegado.denegar(pid))}
      />
    );
  }

  return (
    <div style={{ marginTop: 10, padding: 12, background: "var(--fondo)", border: "2px solid var(--azul-claro)", borderRadius: 8 }}>
      <label style={{ marginTop: 0, fontSize: 12.5, fontWeight: 700, color: "var(--azul)" }}>{label}</label>
      {children}
      {error && <div className="error-msg">⚠ {error}</div>}
      <button type="button" className="btn btn-primary" onClick={onGuardar} disabled={guardando} style={{ marginTop: 10, width: "100%" }}>
        {guardando ? "Guardando..." : labelGuardar || "Guardar y continuar"}
      </button>
      {/* Botón "volver" (28-sep-2026, pedido explícito: "quiero agregar un
          boton de regresar aqui en alguna parte... uno le da a guardar en
          un paso del seguimiento y se abre el otro y se queda ahi") --
          solo aparece en un paso recién desbloqueado (no en uno que se
          reabrió a propósito con "Editar", ahí ya se llegó adonde se
          quería) y solo si de verdad hay un paso anterior al que volver. */}
      {pasoAnterior && !hecho && (
        <button type="button" className="btn secondary" onClick={pasoAnterior.onVolver} style={{ marginTop: 8, width: "100%" }}>
          ← Volver a {pasoAnterior.label}
        </button>
      )}
    </div>
  );
}

// Paso bloqueado, reutilizado por PasoWizard y por Notificaciones al
// cliente (esa sección no sigue el patrón bloqueado/hecho/activo porque
// es una lista, no un valor único).
function PasoBloqueado({ id, label, mensaje, denegado, explicado, onClick }) {
  return (
    <div
      className={denegado.clase(id)}
      onClick={() => onClick(id)}
      title={mensaje}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        padding: "10px 12px",
        marginTop: 10,
        background: "var(--superficie-suave)",
        borderRadius: 8,
        opacity: 0.7,
        cursor: "pointer",
        border: "1px solid transparent",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <IconLock size={14} style={{ flexShrink: 0, color: "var(--texto-suave)" }} />
        <span style={{ fontSize: 13.5, color: "var(--texto-suave)" }}>{label}</span>
      </div>
      {explicado === id && (
        <div className="hint-text" style={{ marginTop: 2 }}>{mensaje}</div>
      )}
    </div>
  );
}
