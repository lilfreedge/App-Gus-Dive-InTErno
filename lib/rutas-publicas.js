// Pantallas que abren los clientes (sin cuenta) o que no son del personal:
// ahí no va la línea de la versión ni se refresca sola la página.
const PUBLICAS = ["/estudiante", "/me-interesa", "/gus", "/inscripcion", "/proximos-viajes", "/confirmar-entrega", "/login", "/registro", "/auth", "/maquetas"];

export function esRutaPublica(ruta = "") {
  return PUBLICAS.some((p) => ruta === p || ruta.startsWith(p + "/"));
}
