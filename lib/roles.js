import { redirect } from "next/navigation";
import { PERMISOS_EQUIPOS } from "@/lib/nav";

export { PERMISOS_EQUIPOS };

const PERMISOS_DEFAULT = {
  // V30 (pedido explícito, notas del 8-oct-2026: "si alguien no tiene
  // permiso de registrar salida ni tanque, que no aparezcan esos botones en
  // inicio"): hasta V29 no existía -- cualquiera con App Interno veía y
  // registraba salidas. migration_54.sql lo deja en true para todos los que
  // ya tenían App Interno ("2. ok"), para no quitarle nada a nadie de golpe.
  registrar_salida: false,
  // V30: rol "Operativo" (pedido explícito, punto 7 de las notas): solo
  // registra llenados, en una sola pantalla (app/dashboard/operativo.js).
  // Se guarda aquí (no en una columna nueva) porque convive con is_admin:
  // Usuario = ninguno de los dos, Administrador = is_admin, Operativo =
  // este. Ver esOperativo() y tieneAcceso() más abajo.
  rol_operativo: false,
  // V34 (migration_66.sql): lo pone la base de datos según la "Pantalla de
  // inicio" del rol. rol_tecnico = rol de App Equipos de clientes con
  // "Mis órdenes asignadas"; rol_equipos = rol de App Interno con "Equipos".
  rol_tecnico: false,
  rol_equipos: false,
  reportes: false,
  catalogo: true,
  historial: false,
  changelog: false,
  manual: false,
  movimientos: false,
  facturacion: false,
  registrar_inspeccion: false,
  registrar_llenado: false,
  registrar_mantenimiento: false,
  // V29 (migration_53.sql): registrar pruebas hidrostáticas de tanques.
  registrar_hidrostatica: false,
  // V32: desde aquí, los 3 de arriba (registrar_inspeccion,
  // registrar_mantenimiento, registrar_hidrostatica) son para VER la
  // pantalla; estos 3 nuevos, para REGISTRAR (pedido explícito). Apagados
  // para todos: el Titular se los da a quien quiera ("no, quítalo y yo se
  // lo pongo"). Ver migration_63.sql (políticas de inserción).
  inspeccion_registrar: false,
  hidrostatica_registrar: false,
  mantenimiento_registrar: false,
  // V29: "Próximos vencimientos" en Más (pedido explícito: "quien tenga el
  // permiso, mismo sistema que ya tienen los otros botones").
  proximos_vencimientos: false,
  catalogo_codigo: false,
  catalogo_regulador: false,
  catalogo_tanque: false,
  compresores: false,
  // V34 (pedido explícito: "ok sí, créame ese acceso separado"): igual que
  // reguladores en la V32, "compresores" pasa a ser VER y este, REGISTRAR
  // mantenimientos. registrar_compresor ("Registrar y editar compresor")
  // ahora también es el que deja cambiar los datos del compresor.
  compresor_mantenimiento_registrar: false,
  correos_semanales: false,
  equipos_clientes: false,
  // Acceso a App Interno, como tal (25-sep-2026, pedido explícito: nueva
  // pantalla "Accesos a apps" desde /espacio, para dar/quitar acceso a
  // cada app por separado). Ver migration_28.sql: se le puso en true a
  // todos los perfiles YA existentes al agregar esta columna, para no
  // sacar de golpe a nadie que ya estuviera usando App Interno -- de
  // aquí en adelante, un perfil nuevo nace sin este acceso hasta que el
  // Titular se lo dé.
  acceso_app_interno: false,
  // V35 (migration_69.sql, pedido explícito: "NECESITO AGREGAR AQUÍ EL
  // ACCESO AL APP DE VIAJES"): la tarjeta de Viajes/Buceos solo sale con
  // este acceso. Se le encendió a las cuentas que ya existían.
  acceso_viajes: false,
  // V37 (migration_70.sql)
  acceso_alquiler: false,
  // V134 (migration_122.sql): Inventario ADMcloud. Nadie lo tiene al
  // principio (el Titular siempre).
  acceso_inventario: false,
  // Control Estudiantes (migration_78.sql): solo el Titular y los
  // administradores lo tienen al principio.
  acceso_estudiantes: false,
  compresores_historial: false,
  // Permisos granulares de App Clientes (23-sep-2026, pedido explícito):
  // equipos_clientes ya gatea poder ENTRAR a la app -- estos 4 son más
  // finos, para acciones puntuales dentro de ella. Sin un permiso dado,
  // el usuario igual puede VER todo, solo no puede hacer esa acción
  // (botones ocultos/deshabilitados).
  equipos_clientes_registrar: false,
  equipos_clientes_agregar_equipo: false,
  equipos_clientes_agregar_cliente: false,
  equipos_clientes_catalogo: false,
  // Editar un Equipo del cliente ya creado (pedido explícito, 23-sep-2026).
  equipos_clientes_editar_equipo: false,
  // "Bitácora movimientos en órdenes" (27-sep-2026, pedido explícito: "pon
  // para yo dar acceso... ponme para yo dar acceso en administracion") --
  // antes era Titular-only a la fuerza (requireTitular); ahora es un
  // permiso granular más, para que el Titular se lo pueda dar a alguien
  // más sin tener que hacerlo Titular o Administrador.
  equipos_clientes_bitacora_movimientos: false,
  // 6 permisos nuevos de la ronda grande de feedback (27-sep-2026,
  // pedido explícito): Historial y Reportes de App Clientes pasan de
  // Titular-only/siempre-visible a permisos granulares; Actualizar
  // estado de orden ahora también se puede ocultar por permiso; y 3
  // permisos nuevos exclusivos de Administradores (misma tabla que
  // equipos_clientes_editar_equipo, ver COLUMNAS_ADMIN en
  // permisos-client.js) para editar el cliente, editar los datos de la
  // orden, y editar el mantenimiento de un Compresor por separado (item
  // 3 de esa ronda, pedido explícito: "una permiso nuevo para eso, no
  // meterlo con editar orden").
  equipos_clientes_historial: false,
  // "Ver bitácora de la orden" (5-oct-2026, pedido explícito: antes era
  // Titular/Administrador hardcodeado, sin forma de dársela a nadie más
  // -- "no me hace sentido tener algo que solo yo pueda ver, cuando el
  // otro es casi igual y lo puedo dar"). Confirmado exclusivo de
  // Administrador/Titular (igual que "equipos_clientes_historial"/
  // "equipos_clientes_bitacora_movimientos", ver COLUMNAS_ADMIN en
  // permisos-client.js) -- la diferencia con el hardcodeo de antes es que
  // ahora el Titular puede dárselo a un Administrador puntual, uno por
  // uno, en vez de ser automático para todos (ver migration_49.sql).
  equipos_clientes_bitacora_orden: false,
  // V139: Conciliación (Más › Conciliación).
  equipos_clientes_conciliacion: false,
  equipos_clientes_reportes: false,
  equipos_clientes_actualizar_estado: false,
  // V34 (pedido explícito: "Bloquéale el acceso al técnico de manipular
  // 'notificaciones al cliente' así como está 'cierre de la orden', eso le
  // corresponde a tienda"): dos permisos aparte, debajo de Actualizar
  // estado. migration_66.sql los encendió a quien ya tenía Actualizar
  // estado ("1. si"). Y "Asignar órdenes" (el Titular siempre).
  equipos_clientes_notificar: false,
  equipos_clientes_cerrar_orden: false,
  equipos_clientes_asignar: false,
  equipos_clientes_editar_cliente: false,
  equipos_clientes_editar_orden: false,
  equipos_clientes_editar_mantenimiento_compresor: false,
  // Item 36, nueva feature (mockup Informe.dc.html): pantalla propia para
  // que el técnico llene el informe de mantenimiento de un Regulador y
  // genere el PDF/correo para el cliente -- permiso granular igual que
  // Actualizar estado de orden (asignable a cualquiera, no exclusivo de
  // Administradores).
  equipos_clientes_informe_mantenimiento: false,
  // Editar un Hold ya creado (feedback sobre v40, pedido explícito: "pon
  // el permiso en administración") -- exclusivo de Administradores, mismo
  // patrón que editar_orden/editar_cliente/editar_equipo.
  equipos_clientes_editar_hold: false,
  // "Listado de clientes" (top nav fijo) y "Listado de órdenes" (tarjeta
  // en Más) no tenían permiso granular propio -- cualquiera con acceso
  // base a la app (equipos_clientes) los veía siempre (28-sep-2026,
  // pedido explícito: "AGREGAR AQUI: Listado de clientes, listado de
  // ordenes" en Permisos > General). "Listado de clientes" se filtra en
  // TopbarClientes.js (es de los 4 fijos del menú superior, ver
  // lib/nav-clientes.js); "Listado de órdenes" se filtra igual que el
  // resto de tarjetas de Más (mas/page.js).
  equipos_clientes_listado_clientes: false,
  equipos_clientes_listado_ordenes: false,
  // V30 (migration_54.sql): registrar / editar servicios del catálogo de
  // App Clientes (antes los daba el permiso de ver Base de datos), y
  // "Clientes por contactar" con permiso propio (antes, el de Reportes).
  equipos_clientes_registrar_servicio: false,
  equipos_clientes_editar_servicio: false,
  equipos_clientes_contactar: false,
  // "Solicitar códigos a almacén" (App Interno, V29, pedido explícito:
  // "controlamos eso servicios, con un boton de acceso al boton de
  // 'Solicitar códigos a almacen'") -- un solo permiso: quien lo tiene ve
  // "Solicitudes al almacén" en Más, puede pedir y puede marcar lo
  // recibido. Ver migration_52.sql.
  solicitudes_almacen: false,
  // V145 (maqueta V184): App Interno › Más › Conciliación (llenados por factura).
  conciliacion_llenados: false,
  // V51: agregar y quitar manuales (verlos, todos). Solo el Titular hasta que
  // se lo dé a alguien.
  manuales_editar: false,
  // V70 (pedido explícito: "una opción para poder dar un acceso especial
  // que solo será para ver... no podrá hacer nada solamente ver, no
  // podrá darle a ningún botón") -- ver ACCIONES_BLOQUEADAS_SOLO_VER y
  // tieneAcceso() más abajo. No es un acceso a ninguna app por sí solo:
  // solo apaga los permisos de ACCIÓN de las apps que la persona ya
  // tenga marcadas en Accesos a apps.
  solo_ver: false,
};

// V70 -- Los permisos de ACCIÓN (crear/editar/borrar/actualizar/
// registrar/etc.) de Equipos de clientes y App Interno: con "solo_ver"
// prendido, tieneAcceso() los apaga aunque el perfil los tenga en true,
// sin tocar los de ENTRAR a cada app (acceso_app_interno, equipos_clientes,
// etc.) ni los de solo VER una sección (catálogo, historial, changelog,
// manual, movimientos, reportes, bitácora, listados...) -- esos siguen
// igual, para que la persona vea exactamente lo mismo que con acceso
// completo. Control Estudiantes y Buceos quedan para una próxima
// actualización (pidió empezar solo con estas dos: "aun no lo estamos
// usando en tienda" las otras dos).
//
// Dos permisos quedan aquí aunque también decidan si una pantalla
// completa se ve (Solicitudes al almacén, Informe de mantenimiento): se
// prefirió bloquear la acción con seguridad, aceptando que esa pantalla
// puntual no se vea para quien tenga "solo ver" -- se puede afinar
// después si hace falta.
const ACCIONES_BLOQUEADAS_SOLO_VER = new Set([
  // App Interno
  "registrar_salida",
  "registrar_llenado",
  "inspeccion_registrar",
  "hidrostatica_registrar",
  "mantenimiento_registrar",
  "compresor_mantenimiento_registrar",
  "solicitudes_almacen",
  "manuales_editar",
  // App Equipos de clientes
  "equipos_clientes_registrar",
  "equipos_clientes_agregar_equipo",
  "equipos_clientes_agregar_cliente",
  "equipos_clientes_editar_equipo",
  "equipos_clientes_editar_cliente",
  "equipos_clientes_editar_orden",
  "equipos_clientes_editar_mantenimiento_compresor",
  "equipos_clientes_editar_hold",
  "equipos_clientes_editar_servicio",
  "equipos_clientes_registrar_servicio",
  "equipos_clientes_notificar",
  "equipos_clientes_cerrar_orden",
  "equipos_clientes_asignar",
  "equipos_clientes_actualizar_estado",
  "equipos_clientes_informe_mantenimiento",
]);

const MENU_PERSONALIZADO_DEFAULT = {
  llenados: true,
  inspeccion_visual: false,
  mantenimiento_reguladores: false,
  compresores: false,
  // Atajo opcional a Solicitudes al almacén (V29, pedido explícito:
  // "dejalo en mas y pon opcion en mi perfil para quienes quieran tener
  // un shortcut en el menu principal") -- apagado por default.
  solicitudes: false,
  // Atajo opcional a Pruebas hidrostáticas (V29), apagado por default.
  pruebas_hidrostaticas: false,
  // Atajo opcional a Próximos vencimientos (V29), apagado por default.
  proximos_vencimientos: false,
};

// Accesos directos opcionales de App Equipos de clientes (23-sep-2026,
// pedido explícito: "agrega boton opcional (asi como esta en app
// interno) para que la gente puedan ver shortcut de reportes en su
// menú") -- mismo mecanismo que MENU_PERSONALIZADO_DEFAULT de arriba,
// pero en su propia columna (menu_personalizado_clientes) para no pisar
// la de App Interno, mismo patrón que orden_menu_clientes.
const MENU_PERSONALIZADO_CLIENTES_DEFAULT = {
  reportes: false,
};

// Trae el perfil (nombre, si es administrador, si es Titular y sus
// permisos) del usuario logueado.
export async function getProfileYUser(supabase) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { user: null, profile: null };

  // BUG corregido (item de la ronda grande de feedback: el atajo
  // "Registro de Órdenes" en Inicio de App Clientes no se quedaba
  // marcado tras activarlo en "Personalizar mi menú") -- esta consulta
  // nunca traía la columna atajos_inicio_clientes, así que el valor
  // guardado nunca volvía al perfil que lee Inicio para decidir qué
  // atajos mostrar, aunque PersonalizarMenuClientes.js sí lo guardaba
  // bien en la base de datos.
  // V31: "*" en vez de una lista de columnas -- así trae también las
  // columnas nuevas (rol_interno_id, rol_clientes_id, eliminado_en) sin que
  // el login se caiga si alguna migración todavía no se corrió.
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();

  return {
    user,
    profile: profile
      ? {
          ...profile,
          permisos: { ...PERMISOS_DEFAULT, ...(profile.permisos || {}) },
          menu_personalizado: {
            ...MENU_PERSONALIZADO_DEFAULT,
            ...(profile.menu_personalizado || {}),
          },
          menu_personalizado_clientes: {
            ...MENU_PERSONALIZADO_CLIENTES_DEFAULT,
            ...(profile.menu_personalizado_clientes || {}),
          },
        }
      : null,
  };
}

// V38 -- un perfil cualquiera (no el de quien está logueado) con sus
// permisos completados con los de por defecto, igual que getProfileYUser.
// Lo usa el menú del técnico cuando el Titular lo ve "como" un técnico.
export function conPermisosDefault(perfil) {
  if (!perfil) return null;
  return { ...perfil, permisos: { ...PERMISOS_DEFAULT, ...(perfil.permisos || {}) } };
}

// Rol "Operativo" (V30) -- ver PERMISOS_DEFAULT.rol_operativo.
export function esOperativo(profile) {
  return !!profile && !profile.es_titular && !!profile.permisos?.rol_operativo;
}

// V34: rol de App Interno con Pantalla de inicio "Equipos (para rol
// técnico)": entra directo a Equipos, sin "Inicio" en el menú.
export function esRolEquipos(profile) {
  return !!profile && !profile.es_titular && !profile.is_admin && !!profile.permisos?.rol_equipos;
}

// Técnico (V34): rol de App Equipos de clientes con Pantalla de inicio
// "Mis órdenes asignadas". Entra directo a sus órdenes y su menú solo tiene
// "Mis órdenes" e "Historial de órdenes".
export function esTecnico(profile) {
  return !!profile && !profile.es_titular && !profile.is_admin && !!profile.permisos?.rol_tecnico;
}

// El Titular siempre tiene acceso total a todo, sin importar `permisos`.
// Un Operativo (V30) solo puede registrar llenados -- cualquier otro
// permiso que tuviera guardado de antes no cuenta mientras tenga ese rol
// (no se borra, por si vuelve a ser Usuario).
//
// V31: "Operativo" ahora es un rol editable (migration_61.sql) y el rol
// manda: quien tiene un rol con Inicio "solo llenados" tiene exactamente
// los accesos del rol (llenados + las secciones extra que se le marquen).
// Solo si todavía no tiene rol asignado (migración sin correr) se mantiene
// la regla vieja de V30: únicamente llenados.
export function tieneAcceso(profile, seccion) {
  if (!profile) return false;
  if (profile.permisos?.solo_ver && ACCIONES_BLOQUEADAS_SOLO_VER.has(seccion)) return false;
  if (profile.es_titular) return true;
  if (profile.permisos?.rol_operativo && !profile.rol_interno_id) {
    return seccion === "registrar_llenado" || seccion === "acceso_app_interno";
  }
  return !!profile.permisos?.[seccion];
}

// V129 ("confírmame full que ese acceso de solo ver es exclusivamente para
// ver" → "ok"): "Solo ver" en todas las apps. El Titular y los administradores
// nunca lo tienen (Accesos a apps no deja prender los dos a la vez).
export function esSoloVer(profile) {
  return !!profile && !profile.es_titular && !profile.is_admin && !!profile.permisos?.solo_ver;
}

export function tieneAlguno(profile, secciones) {
  return secciones.some((s) => tieneAcceso(profile, s));
}

// Para usar al inicio de páginas/acciones que son solo de administrador.
// Si no es admin (ni Titular), lo manda de vuelta al dashboard.
export async function requireAdmin(supabase) {
  const { user, profile } = await getProfileYUser(supabase);

  if (!user || !(profile?.is_admin || profile?.es_titular)) {
    redirect("/dashboard");
  }

  return { user, profile };
}

// Para páginas que son solo del Titular (p. ej. Administración).
export async function requireTitular(supabase) {
  const { user, profile } = await getProfileYUser(supabase);

  if (!user || !profile?.es_titular) {
    redirect("/dashboard");
  }

  return { user, profile };
}

// Para páginas visibles según profiles.permisos (p. ej. Historial),
// donde el Titular siempre tiene acceso sin importar el valor guardado.
export async function requirePermiso(supabase, seccion) {
  const { user, profile } = await getProfileYUser(supabase);

  if (!user || !tieneAcceso(profile, seccion)) {
    redirect("/dashboard");
  }

  return { user, profile };
}

// Para las pantallas de App Interno (V30, "corrige todos los accesos"):
// antes varias se podían abrir escribiendo la dirección aunque la persona
// no tuviera el permiso. Exige el acceso a App Interno, saca al Operativo
// (que solo tiene su pantalla de Inicio) y, si se pasan claves, que tenga
// al menos una.
export async function requireInterno(supabase, claves = []) {
  const { user, profile } = await getProfileYUser(supabase);

  if (!user || !profile) redirect("/login");
  if (!tieneAcceso(profile, "acceso_app_interno")) redirect("/espacio");
  const lista = Array.isArray(claves) ? claves : [claves];
  // V31: el Operativo (Inicio de llenados) puede entrar a las secciones
  // extra que le dé su rol; a las pantallas sin permiso propio, no.
  if (esOperativo(profile) && lista.length === 0) redirect("/dashboard");
  if (lista.length > 0 && !tieneAlguno(profile, lista)) redirect("/dashboard");

  return { user, profile };
}

// Para páginas de App Clientes gateadas por uno de los permisos
// granulares nuevos (item 15, 23-sep-2026: registrar orden, agregar
// equipo, agregar cliente, acceso a Base de datos). A diferencia de
// requirePermiso, si falta el permiso puntual no manda a /dashboard
// (eso es de App Interno, sacaría de la app a alguien que sí tiene
// acceso a ella) sino de vuelta a una página de App Clientes -- sin el
// permiso, el usuario igual puede VER todo, solo no puede hacer esa
// acción en concreto.
export async function requirePermisoClientes(supabase, seccion, redirectTo = "/app-clientes") {
  const { user, profile } = await getProfileYUser(supabase);

  if (!user || !tieneAcceso(profile, "equipos_clientes")) {
    redirect("/dashboard");
  }
  if (!tieneAcceso(profile, seccion)) {
    redirect(redirectTo);
  }

  return { user, profile };
}
