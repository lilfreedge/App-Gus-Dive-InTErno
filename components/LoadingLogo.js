// Componente reutilizable para las pantallas de carga (loading.js) de cada
// ruta. Muestra el ícono chico de Gus centrado, con una animación sutil de
// pulso, mientras Next.js prepara los datos del server component.
// V69: el mismo diseño para cada app, con su color (fondo) y, si hace falta,
// el logo en blanco (filtro) para que se vea sobre un fondo de color fuerte.
// Sin props, sigue igual que siempre (navy, logo rojo y blanco): App Interno
// y App Equipos de clientes.
// V85: `src` para usar otro logo (Control Estudiantes usa el suyo).
// V139: el grafito de la barra de App Interno. Su pantalla de carga salía azul
// marino porque el grafito (--azul en body:has(.topbar-interno)) solo se pone
// cuando la barra ya está en pantalla.
export const LOADING_INTERNO = "#36454f";

// V139: `dentro` = la misma pantalla de carga pero dentro de la pantalla (sin
// tapar la barra), para cuando una parte del app trae algo más; `chico` =
// dentro de una tarjeta. Reemplazan el "Cargando…" en letras.
export default function LoadingLogo({ fondo, blanco, src = "/logo-gus-icon.png", dentro, chico }) {
  if (dentro || chico) {
    return (
      <div className={`loading-logo-dentro${chico ? " loading-logo-chico" : ""}`} role="status" aria-label="Cargando">
        <img src={src} alt="" className="loading-logo-icon" style={blanco ? { filter: "brightness(0) invert(1)" } : undefined} />
      </div>
    );
  }
  return (
    <div className="loading-logo-wrap" style={fondo ? { background: fondo } : undefined}>
      <img src={src} alt="Cargando" className="loading-logo-icon" style={blanco ? { filter: "brightness(0) invert(1)" } : undefined} />
    </div>
  );
}
