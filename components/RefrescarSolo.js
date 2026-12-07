"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { esRutaPublica } from "@/lib/rutas-publicas";

// V119 (él: "hay que arreglar el problema de raíz", con la foto de Fred: en su
// Inicio no salía "Le hace falta llenado" en las órdenes 2160 y 2191, y a Pipe
// sí). Las pantallas del personal se arman en el servidor cuando se abren; si
// alguien deja el app abierta (la computadora o el celular de la tienda), sigue
// enseñando lo de esa vez y no se entera de lo que otro cambió. Ahora se
// vuelven a pedir solas: al volver a la pestaña o al app (si pasó más de 1
// minuto) y cada 5 minutos mientras está a la vista. Lo que alguien está
// escribiendo en un formulario no se pierde (solo se refrescan los datos).
// Control Estudiantes, Buceos y Alquiler cargan sus datos de otra forma: no
// entran aquí.
const APPS_CLIENTE = ["/control-estudiantes", "/viajes-buceos", "/alquiler"];
const AL_VOLVER_MS = 60 * 1000;
const CADA_MS = 5 * 60 * 1000;

export default function RefrescarSolo() {
  const router = useRouter();
  const ruta = usePathname() || "";
  const ultima = useRef(Date.now());
  const activo = !esRutaPublica(ruta) && !APPS_CLIENTE.some((a) => ruta === a || ruta.startsWith(a + "/"));

  useEffect(() => {
    ultima.current = Date.now();
  }, [ruta]);

  useEffect(() => {
    if (!activo) return;
    const refrescar = () => {
      ultima.current = Date.now();
      router.refresh();
    };
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - ultima.current > AL_VOLVER_MS) refrescar();
    };
    const cada = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - ultima.current >= CADA_MS) refrescar();
    }, 30 * 1000);
    const alRegresarAtras = (e) => {
      if (e.persisted) refrescar();
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    window.addEventListener("pageshow", alRegresarAtras);
    return () => {
      clearInterval(cada);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
      window.removeEventListener("pageshow", alRegresarAtras);
    };
  }, [activo, router]);

  return null;
}
