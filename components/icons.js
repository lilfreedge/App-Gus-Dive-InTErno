// Íconos de línea simples (sin librería externa), en el color que herede del texto.

function Base({ children, size = 22, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconPackage(props) {
  return (
    <Base {...props}>
      <path d="M21 8L12 3 3 8v8l9 5 9-5V8z" />
      <path d="M3 8l9 5 9-5" />
      <path d="M12 13v8" />
    </Base>
  );
}

export function IconTank(props) {
  return (
    <Base {...props}>
      <rect x="8" y="4" width="8" height="17" rx="4" />
      <path d="M10 4V2h4v2" />
      <path d="M8 9h8" />
    </Base>
  );
}

export function IconHistory(props) {
  return (
    <Base {...props}>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
      <path d="M12 8v4l3 2" />
    </Base>
  );
}

export function IconReport(props) {
  return (
    <Base {...props}>
      <path d="M6 3h9l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M15 3v5h5" />
      <path d="M9 13h6" />
      <path d="M9 17h6" />
    </Base>
  );
}

export function IconCatalog(props) {
  return (
    <Base {...props}>
      <path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2V5z" />
      <path d="M19 17H6a2 2 0 0 0-2 2" />
      <path d="M8 7h7" />
      <path d="M8 11h7" />
    </Base>
  );
}

export function IconUsers(props) {
  return (
    <Base {...props}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.5a3.2 3.2 0 0 1 0 6.2" />
      <path d="M18.5 20a6 6 0 0 0-3.5-8" />
    </Base>
  );
}

export function IconBook(props) {
  return (
    <Base {...props}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      <path d="M9 7h7" />
      <path d="M9 11h7" />
    </Base>
  );
}

export function IconEdit(props) {
  return (
    <Base {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </Base>
  );
}

export function IconTrash(props) {
  return (
    <Base {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </Base>
  );
}

export function IconPlus(props) {
  return (
    <Base {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Base>
  );
}

export function IconLogout(props) {
  return (
    <Base {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </Base>
  );
}

export function IconArrowLeft(props) {
  return (
    <Base {...props}>
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </Base>
  );
}

export function IconArrowRight(props) {
  return (
    <Base {...props}>
      <path d="M5 12h14" />
      <path d="M12 5l7 7-7 7" />
    </Base>
  );
}

export function IconGear(props) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Base>
  );
}

export function IconSearch(props) {
  return (
    <Base {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </Base>
  );
}

export function IconAlert(props) {
  return (
    <Base {...props}>
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.3 3.9L2.6 18a1.5 1.5 0 0 0 1.3 2.3h16.2a1.5 1.5 0 0 0 1.3-2.3L13.7 3.9a1.5 1.5 0 0 0-2.6 0z" />
    </Base>
  );
}

export function IconMinus(props) {
  return (
    <Base {...props}>
      <path d="M5 12h14" />
    </Base>
  );
}

// Tanque con una flecha entrando (llenado) -- distinto de IconTank, que es
// el tanque "genérico" (sin flecha) usado en Catálogo > Tanques.
export function IconTankFill(props) {
  return (
    <Base {...props}>
      <path d="M12 1v7" />
      <path d="M9 5l3 3 3-3" />
      <rect x="8" y="10" width="8" height="12" rx="3.5" />
      <path d="M8 14.5h8" />
    </Base>
  );
}

export function IconEye(props) {
  return (
    <Base {...props}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </Base>
  );
}

// Calendario con reloj (V29, "Próximos vencimientos" en Más): lo que
// vence pronto -- mantenimientos, inspecciones y pruebas hidrostáticas.
export function IconCalendar(props) {
  return (
    <Base {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M12 14v3l2 1" />
    </Base>
  );
}

// Manómetro (V29, "Pruebas hidrostáticas" en Equipos › Tanques): carátula
// redonda con marcas y la aguja -- distinto de IconEye (inspección visual)
// y de IconTankFill (llenados), los otros dos del mismo grupo.
export function IconGauge(props) {
  return (
    <Base {...props}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 13l3.5-3.5" />
      <path d="M7 13h1M16 13h1M12 8v1M8.5 9.5l.7.7M15.5 9.5l-.7.7" />
      <path d="M10 2h4" />
      <path d="M12 2v3" />
    </Base>
  );
}

export function IconWrench(props) {
  return (
    <Base {...props}>
      <path d="M14.7 6.3a4 4 0 0 1-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 1 5.4-5.4l-2.6 2.6-2-2 2.6-2.6z" />
    </Base>
  );
}

// Careta de buceo (6-oct-2026, pedido explícito: tarjeta nueva "Viajes/
// Buceos" en /espacio) -- marco redondeado (el lente), bolsillo de nariz
// abajo al centro, y la correa saliendo a los lados.
export function IconDivingMask(props) {
  return (
    <Base {...props}>
      <rect x="4" y="6" width="16" height="10" rx="5" />
      <path d="M10 16v1.5a2 2 0 0 0 4 0V16" />
      <path d="M4 10L1 9.3M20 10l3-0.7" />
    </Base>
  );
}

// Regulador de buceo: primera etapa (el disco que va en la válvula del
// tanque) + manguera curva + segunda etapa/boquilla -- ítem 8 del feedback
// de v14 (22-sep-2026): reemplaza a IconWrench en la tarjeta de
// "Mantenimiento de reguladores" del hub de Equipos, para no confundirlo
// con un ícono genérico de "mantenimiento".
export function IconRegulator(props) {
  return (
    <Base {...props}>
      <circle cx="7" cy="6" r="3" />
      <path d="M9.3 8.2c3.2 2 4.7 5.4 3.5 9.3" />
      <path d="M10.5 20.5h5a2.2 2.2 0 0 0 0-4.4h-3.3" />
    </Base>
  );
}

// Compresor: tanque horizontal ancho con dos patas de apoyo (sin
// manómetro -- versión simplificada a pedido, 2026-09-21).
export function IconCompressor(props) {
  return (
    <Base {...props}>
      <rect x="3" y="7" width="18" height="9" rx="4.5" />
      <path d="M8 16v3" />
      <path d="M16 16v3" />
    </Base>
  );
}

export function IconMail(props) {
  return (
    <Base {...props}>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 6.5l10 7 10-7" />
    </Base>
  );
}

export function IconReceipt(props) {
  return (
    <Base {...props}>
      <path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2z" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
    </Base>
  );
}

export function IconShuffle(props) {
  return (
    <Base {...props}>
      <path d="M3 6h4l7 12h4" />
      <path d="M14 6h4l1.5 2.5" />
      <path d="M3 18h4l3.2-5.5" />
      <path d="M17 3l3 3-3 3" />
      <path d="M17 15l3 3-3 3" />
    </Base>
  );
}

export function IconClock(props) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Base>
  );
}

export function IconLock(props) {
  return (
    <Base {...props}>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </Base>
  );
}

export function IconCheck(props) {
  return (
    <Base {...props}>
      <polyline points="20 6 9 17 4 12" />
    </Base>
  );
}

// Ícono de "actualizar estado" (item 3, pedido explícito, 27-sep-2026:
// "cambiar icono de seguimiento en registro de ordenes... quiero algo
// relacionado con 'actualizar estado'") -- dos flechas circulares, el
// símbolo estándar de refrescar/actualizar. Reemplaza a IconCheck en el
// atajo de Registro de Órdenes.
export function IconRefresh(props) {
  return (
    <Base {...props}>
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </Base>
  );
}

export function IconSend(props) {
  return (
    <Base {...props}>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </Base>
  );
}

export function IconCamera(props) {
  return (
    <Base {...props}>
      <path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="14" r="3.5" />
    </Base>
  );
}

export function IconPhone(props) {
  return (
    <Base {...props}>
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.5 2.8.7A2 2 0 0 1 22 16.9z" />
    </Base>
  );
}

// Portapapeles (bitácora de órdenes en App Clientes > Más).
export function IconClipboard(props) {
  return (
    <Base {...props}>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
    </Base>
  );
}

// V34 -- "Notificaciones al cliente" (permiso nuevo en Roles/Permisos).
export function IconBell(props) {
  return (
    <Base {...props}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </Base>
  );
}

// V34 -- ícono de App Interno (maqueta-v34-3.html, opción 4C-1 "fachada
// plana", elegida por el usuario: "icono: 4c-1"): la tienda con un tanque
// en la vitrina, sin toldo ("no me gusta el toldo que se le ve").
export function IconTiendaTanque(props) {
  return (
    <Base {...props}>
      <rect x="3" y="4" width="18" height="3.6" rx="0.8" />
      <path d="M5 7.6V20h14V7.6" />
      <rect x="6.9" y="13.6" width="3.6" height="6.4" rx="1.8" />
      <path d="M8.7 13.6v-1.6" />
      <path d="M7.9 12h1.6" />
      <path d="M13.5 20v-6h3.5v6" />
    </Base>
  );
}

// V34 -- "Vinculado con" (roles vinculados entre las dos apps).
export function IconLink(props) {
  return (
    <Base {...props}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </Base>
  );
}


// V37 -- Viajes/Buceos: tres buzos nadando (pedido explícito: "pon a 3
// buzos y ponlo un poco más grandes"; opción V8 de plan-v37-ronda3.html).
// Siluetas rellenas: a tamaño chico se entienden mejor que en líneas.
export function IconBuzos(props) {
  return <Base {...props}><g transform="translate(-0.6 -1.0) scale(0.56)"><g fill="currentColor" stroke="none"><circle cx="4.6" cy="8.4" r="2.3"/><path d="M6.4 8.6c2.6.6 5.4 1.8 7.8 3.2l-.9 1.8c-2.6-1-5-2-7.6-3z"/><rect x="7.6" y="5.6" width="5.6" height="2.2" rx="1.1" transform="rotate(22 10.4 6.7)"/><path d="M7.6 10.2l1.2 1-4.4 3.2-.9-1.2z"/><path d="M13.4 11.6l4.4.6-.2 1.4-4.6-.2zM13 12.6l3.8 2.6-.8 1.2-3.8-2.4z"/><path d="M17.6 11.8l4.6-1.4.2 2.8-4.6.6zM16.4 14.8l4.2 2.4-1.4 2.2-3.6-3.2z"/></g></g><g transform="translate(10.2 4.4) scale(0.56)"><g fill="currentColor" stroke="none"><circle cx="4.6" cy="8.4" r="2.3"/><path d="M6.4 8.6c2.6.6 5.4 1.8 7.8 3.2l-.9 1.8c-2.6-1-5-2-7.6-3z"/><rect x="7.6" y="5.6" width="5.6" height="2.2" rx="1.1" transform="rotate(22 10.4 6.7)"/><path d="M7.6 10.2l1.2 1-4.4 3.2-.9-1.2z"/><path d="M13.4 11.6l4.4.6-.2 1.4-4.6-.2zM13 12.6l3.8 2.6-.8 1.2-3.8-2.4z"/><path d="M17.6 11.8l4.6-1.4.2 2.8-4.6.6zM16.4 14.8l4.2 2.4-1.4 2.2-3.6-3.2z"/></g></g><g transform="translate(1.2 11.2) scale(0.56)"><g fill="currentColor" stroke="none"><circle cx="4.6" cy="8.4" r="2.3"/><path d="M6.4 8.6c2.6.6 5.4 1.8 7.8 3.2l-.9 1.8c-2.6-1-5-2-7.6-3z"/><rect x="7.6" y="5.6" width="5.6" height="2.2" rx="1.1" transform="rotate(22 10.4 6.7)"/><path d="M7.6 10.2l1.2 1-4.4 3.2-.9-1.2z"/><path d="M13.4 11.6l4.4.6-.2 1.4-4.6-.2zM13 12.6l3.8 2.6-.8 1.2-3.8-2.4z"/><path d="M17.6 11.8l4.6-1.4.2 2.8-4.6.6zM16.4 14.8l4.2 2.4-1.4 2.2-3.6-3.2z"/></g></g></Base>;
}

// Control Estudiantes: birrete de graduación.
export function IconEstudiantes(props) {
  return (
    <Base {...props}>
      <path d="M2 9l10-4 10 4-10 4z" />
      <path d="M6 11v4.5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V11" />
      <path d="M22 9v5" />
    </Base>
  );
}

// V37 -- Alquiler: wetsuit largo (mangas y piernas) y un tanque, sin careta
// (pedido explícito: "W4 sin la careta", plan-v37-ronda4.html).
export function IconAlquiler(props) {
  return <Base {...props}><g fill="currentColor" stroke="none"><path d="M7.4 2.6Q9 4.2 10.6 2.6L13.8 4.2L16.4 13.4L14.4 13.8L12.4 7.6L12.2 12.8L12 21.6L9.6 21.6L9 13.4L8.4 21.6L6 21.6L5.8 12.8L5.6 7.6L3.6 13.8L1.6 13.4L4.2 4.2Z"/><rect x="18.2" y="10.6" width="4.2" height="11" rx="2.1"/><rect x="19.6" y="8" width="1.4" height="3" rx=".5"/></g></Base>;
}

// V43 -- Viajes/Buceos sin emojis (pedido de Pipe: "quitemos los emojis,
// usemos iconos de lo que usamos"): mensaje, clip, candado abierto,
// impresora y cerrar, en el mismo estilo de línea.
export function IconChat(props) {
  return (
    <Base {...props}>
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
    </Base>
  );
}

export function IconClip(props) {
  return (
    <Base {...props}>
      <path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
    </Base>
  );
}

export function IconUnlock(props) {
  return (
    <Base {...props}>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
    </Base>
  );
}

export function IconPrint(props) {
  return (
    <Base {...props}>
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </Base>
  );
}

export function IconX(props) {
  return (
    <Base {...props}>
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </Base>
  );
}

// V58 -- Estadísticas (barras).
export function IconChart(props) {
  return (
    <Base {...props}>
      <path d="M4 20h16" />
      <rect x="6" y="11" width="3" height="7" rx="0.6" />
      <rect x="11" y="6" width="3" height="12" rx="0.6" />
      <rect x="16" y="9" width="3" height="9" rx="0.6" />
    </Base>
  );
}

// V84 -- App Gus Dive (la de los clientes): el menú de abajo y Contacto.
export function IconHome(props) {
  return (
    <Base {...props}>
      <path d="M3 11l9-7 9 7" />
      <path d="M5 10v10h5v-6h4v6h5V10" />
    </Base>
  );
}

export function IconUser(props) {
  return (
    <Base {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </Base>
  );
}

export function IconMapPin(props) {
  return (
    <Base {...props}>
      <path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </Base>
  );
}

// V85 -- App Gus Dive, Contacto: Instagram y la página web.
export function IconInstagram(props) {
  return (
    <Base {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </Base>
  );
}

// V105 -- App Gus Dive: botón "Gus info" de arriba (maqueta V108, "110. C").
export function IconInfo(props) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <circle cx="12" cy="7.8" r="0.6" fill="currentColor" />
    </Base>
  );
}

export function IconGlobe(props) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
    </Base>
  );
}

// V149 (maqueta V189, "D, el cangrejo"): el cangrejo robótico de los usuarios
// bot ("Bot Gus"). Sale al lado del nombre: ver components/NombreUsuario.js.
export function IconCangrejoBot(props) {
  return (
    <Base {...props}>
      <path d="M6 14.5c0-3 2.7-5 6-5s6 2 6 5-2.7 4.5-6 4.5-6-1.5-6-4.5z" />
      <rect x="9" y="12.6" width="1.9" height="1.9" rx="0.3" fill="currentColor" stroke="none" />
      <rect x="13.1" y="12.6" width="1.9" height="1.9" rx="0.3" fill="currentColor" stroke="none" />
      <path d="M12 9.5V6.8" />
      <circle cx="12" cy="5.6" r="0.9" />
      <path d="M6.5 12.5 4 9.5" />
      <path d="M2.5 5.5c-1 2.5 0 4 1.7 4s2.8-1.5 1.8-4L4.3 7.3z" />
      <path d="M17.5 12.5 20 9.5" />
      <path d="M21.5 5.5c1 2.5 0 4-1.7 4s-2.8-1.5-1.8-4l1.7 1.8z" />
      <path d="M7.5 18 5.5 20.5M16.5 18l2 2.5" />
    </Base>
  );
}
