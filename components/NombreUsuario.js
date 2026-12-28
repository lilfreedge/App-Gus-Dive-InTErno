import { IconCangrejoBot } from "@/components/icons";

// V149 (maqueta V189, "D, el cangrejo"): el nombre de quien hizo algo. Si es un
// usuario bot (su nombre es "Bot" o empieza con "Bot ", como "Bot Gus"), sale el
// cangrejo robótico delante, para que se note que no lo hizo una persona.
export function esNombreDeBot(nombre) {
  return /^bot(\s|$)/i.test(String(nombre || "").trim());
}

export default function NombreUsuario({ nombre, vacio = "—" }) {
  if (!esNombreDeBot(nombre)) return <>{nombre || vacio}</>;
  return (
    <span className="nombre-bot">
      <IconCangrejoBot size={17} aria-hidden="true" />
      {nombre}
    </span>
  );
}
