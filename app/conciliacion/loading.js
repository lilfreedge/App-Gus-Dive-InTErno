import LoadingLogo, { LOADING_INTERNO } from "@/components/LoadingLogo";

// V145: App Interno › Más › Conciliación, en grafito como su barra (regla de
// las pantallas de carga: cada carpeta nueva lleva la suya).
export default function Loading() {
  return <LoadingLogo fondo={LOADING_INTERNO} />;
}
