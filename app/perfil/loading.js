import LoadingLogo, { LOADING_INTERNO } from "@/components/LoadingLogo";

// V139: App Interno en grafito, como su barra (antes salía azul marino).
export default function Loading() {
  return <LoadingLogo fondo={LOADING_INTERNO} />;
}
