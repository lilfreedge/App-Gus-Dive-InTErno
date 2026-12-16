import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, tieneAcceso, esSoloVer } from "@/lib/roles";
import AlquilerApp from "@/components/alquiler/AlquilerApp";

export const dynamic = "force-dynamic";

// App Alquiler (migration_82.sql). Todas las pantallas de /alquiler/... las
// dibuja AlquilerApp; aquí solo se revisa el acceso (Accesos a apps).
export default async function AlquilerLayout() {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  if (!profile) redirect("/login");
  if (!tieneAcceso(profile, "acceso_alquiler")) redirect("/espacio?elegir=1");

  const nombre = profile.full_name || "";
  const yo = {
    id: user.id,
    nombre,
    corto: nombre.trim().split(/\s+/)[0] || "Yo",
    correo: user.email || "",
    esTitular: !!profile.es_titular,
    verChangelog: tieneAcceso(profile, "changelog"),
    // V124 (nota 13-dic, "9. ok. si"): el rol en el menú de la tuerca, como App Interno.
    rol: profile.es_titular ? "Titular" : profile.permisos?.rol_operativo ? "Operativo" : profile.is_admin ? "Administrador" : "Usuario",
  };
  // Precios y equipos: el Titular, los administradores o quien tenga
  // "alq_equipos" (lo mismo que revisa la base, alq_puede('alq_equipos')).
  // V129: con "Solo ver" puede mirar, nada más (la base tampoco lo deja guardar).
  const soloVer = esSoloVer(profile);
  const p = {
    equipos: !soloVer && !!(profile.es_titular || profile.is_admin || profile.permisos?.alq_equipos),
    // V61: cambiar una factura ya puesta, editar y borrar: Titular o administrador.
    admin: !!(profile.es_titular || profile.is_admin),
    borrar: !!profile.es_titular,
    soloVer,
  };
  return <AlquilerApp p={p} yo={yo} />;
}
