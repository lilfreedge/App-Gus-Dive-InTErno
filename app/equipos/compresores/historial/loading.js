import LoadingLogo, { LOADING_INTERNO } from "@/components/LoadingLogo";

// V139 ("arréglalo todo": pantallas de carga al entrar y al navegar): App
// Interno, en grafito como su barra. Hay uno en cada carpeta del app porque en
// Next la pantalla de carga de una carpeta sale cuando cambia la pantalla de
// adentro; sin él, al tocar se quedaba quieta la pantalla de antes.
export default function Loading() {
  return <LoadingLogo fondo={LOADING_INTERNO} />;
}
