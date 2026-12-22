"use client";

import { useSearchParams } from "next/navigation";
import LoadingLogo, { LOADING_INTERNO } from "@/components/LoadingLogo";

// V139: Mi perfil y Novedades se abren desde cualquier app (?app= / ?desde=).
// Su pantalla de carga sale con el color del app de donde vienes.
export default function LoadingPorApp({ porDefecto = "general" }) {
  const sp = useSearchParams();
  const app = String(sp?.get("app") || sp?.get("desde") || porDefecto);
  if (app === "estudiantes") return <LoadingLogo fondo="#f6ce46" src="/logo-gus-estudiantes-transparente.png" />;
  if (app === "buceos" || app === "viajes") return <LoadingLogo fondo="#4EBAE8" />;
  if (app === "alquiler") return <LoadingLogo fondo="#cd392a" blanco src="/logo-gus-franjas.png" />;
  if (app === "interno") return <LoadingLogo fondo={LOADING_INTERNO} />;
  return <LoadingLogo />;
}
