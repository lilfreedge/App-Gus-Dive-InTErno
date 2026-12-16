import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, tieneAcceso, esSoloVer } from "@/lib/roles";
import InventarioApp from "@/components/inventario/InventarioApp";

export const dynamic = "force-dynamic";

export const metadata = { title: "Inventario ADMcloud — Gus Dive" };

// V134: Inventario ADMcloud (maquetas V173–V175, migration_122.sql). Entra el
// Titular y quien tenga "Inventario ADMcloud" en Accesos a apps. Cerrar o
// borrar un conteo: el Titular y los administradores.
export default async function InventarioPage() {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  if (!profile) redirect("/login");
  if (!tieneAcceso(profile, "acceso_inventario")) redirect("/espacio?elegir=1");

  const nombre = profile.full_name || "";
  const yo = {
    id: user.id,
    nombre,
    corto: nombre.trim().split(/\s+/)[0] || "Yo",
    esJefe: !!(profile.es_titular || profile.is_admin),
    soloVer: esSoloVer(profile),
  };
  return <InventarioApp yo={yo} />;
}
