"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { esRutaPublica } from "@/lib/rutas-publicas";

// V119 (maqueta V120, "262. B": "¿dónde pudiéramos poner sutilmente que se vea
// la versión actual que tiene el app?"): una línea gris al final de cada
// pantalla de las apps del personal. El número y la fecha salen solos de la
// primera entrada del Changelog (next.config.mjs). Si alguien no ve esta línea,
// o ve un número viejo, su pantalla no es la versión de ahora.
const MESES = { enero: "ene", febrero: "feb", marzo: "mar", abril: "abr", mayo: "may", junio: "jun", julio: "jul", agosto: "ago", septiembre: "sep", octubre: "oct", noviembre: "nov", diciembre: "dic" };

function fechaCorta(texto = "") {
  const m = texto.match(/(\d{1,2}) de ([a-záéíóú]+),? (\d{4})/i);
  if (!m) return texto;
  return `${m[1]} ${MESES[m[2].toLowerCase()] || m[2]} ${m[3]}`;
}

export default function PieVersion() {
  const ruta = usePathname() || "";
  const version = process.env.NEXT_PUBLIC_VERSION_APP;
  if (!version || esRutaPublica(ruta)) return null;
  const desde = ruta.startsWith("/app-clientes") || ruta.startsWith("/tecnico")
    ? "?desde=clientes"
    : ruta.startsWith("/viajes-buceos")
      ? "?desde=viajes"
      : ruta.startsWith("/control-estudiantes")
        ? "?desde=estudiantes"
        : "";
  const fecha = fechaCorta(process.env.NEXT_PUBLIC_VERSION_FECHA || "");
  return (
    <div className="pie-version">
      Versión {version}
      {fecha ? ` · ${fecha}` : ""} · <Link href={`/changelog${desde}`}>Ver los cambios</Link>
    </div>
  );
}
