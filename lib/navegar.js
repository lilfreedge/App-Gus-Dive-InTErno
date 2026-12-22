// V139 ("arréglalo todo": pantallas de carga al navegar). Control Estudiantes,
// Buceos y Alquiler dibujan todo desde el navegador con los datos que ya
// bajaron al entrar. Antes, cada toque (router.push) le preguntaba al servidor
// por la pantalla nueva y, mientras tanto, se quedaba quieta la de antes sin
// enseñar nada. Ahora el cambio es al instante: se cambia la dirección con
// window.history.pushState (Next la sincroniza con usePathname desde la 14.1)
// y "atrás" del navegador sigue funcionando.
export function irSinEsperar(url) {
  if (typeof window === "undefined") return;
  const actual = window.location.pathname + window.location.search;
  if (url !== actual) window.history.pushState(null, "", url);
  window.scrollTo(0, 0);
}
