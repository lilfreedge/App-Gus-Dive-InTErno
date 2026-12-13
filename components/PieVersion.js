"use client";

import { usePathname } from "next/navigation";
import { esRutaPublica } from "@/lib/rutas-publicas";

// V119 (maqueta V120, "262. B": "¿dónde pudiéramos poner sutilmente que se vea
// la versión actual que tiene el app?"): una línea gris al final de cada
// pantalla de las apps del personal. El número y la fecha salen solos de la
// primera entrada del Changelog (next.config.mjs). Si alguien no ve esta línea,
// o ve un número viejo, su pantalla no es la versión de ahora.
const MESES = { enero: "ene", febrero: "feb", marzo: "mar", abril: "abr", mayo: "may", junio: "jun", julio: "jul", agosto: "ago", septiembre: "sep", octubre: "oct", noviembre: "nov", diciembre: "dic" };

// V123 (nota 12-dic, "1. sí"): si la versión se trabajó en varios días, del
// primero al último: "8 al 12 de diciembre, 2026" → "8-12 dic 2026";
// "28 de noviembre al 2 de diciembre, 2026" → "28 nov-2 dic 2026".
const mes = (t) => MESES[String(t).toLowerCase()] || t;
function fechaCorta(texto = "") {
  const dos = texto.match(/(\d{1,2})(?: de ([a-záéíóú]+))? al (\d{1,2}) de ([a-záéíóú]+),? (\d{4})/i);
  if (dos) return dos[2] ? `${dos[1]} ${mes(dos[2])}-${dos[3]} ${mes(dos[4])} ${dos[5]}` : `${dos[1]}-${dos[3]} ${mes(dos[4])} ${dos[5]}`;
  const m = texto.match(/(\d{1,2}) de ([a-záéíóú]+),? (\d{4})/i);
  if (!m) return texto;
  return `${m[1]} ${mes(m[2])} ${m[3]}`;
}

export default function PieVersion() {
  const ruta = usePathname() || "";
  const version = process.env.NEXT_PUBLIC_VERSION_APP;
  if (!version || esRutaPublica(ruta)) return null;
  const fecha = fechaCorta(process.env.NEXT_PUBLIC_VERSION_FECHA || "");
  return (
    <div className="pie-version">
      Versión {version}
      {/* V120 (maqueta V124, "4": "quita ese botón de ver los cambios"). */}
      {fecha ? ` · ${fecha}` : ""}
    </div>
  );
}
