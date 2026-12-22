import LoadingLogo from "@/components/LoadingLogo";

// V139 ("arréglalo todo": pantallas de carga al entrar y al navegar). Hay uno
// en cada carpeta porque en Next la pantalla de carga de una carpeta sale
// cuando cambia la pantalla de adentro.
export default function Loading() {
  return <LoadingLogo />;
}
