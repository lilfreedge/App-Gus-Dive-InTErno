import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, esTecnico, esSoloVer } from "@/lib/roles";
import TopbarClient from "./TopbarClient";
import { contarLlenadosPorConciliarViejos } from "@/lib/conciliacion";

export default async function AppHeader() {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);

  if (!user) return null;

  const nombreCompleto = profile?.full_name || user.email;
  const nombre = nombreCompleto.split(" ")[0];
  // V148 ("5. sí"): aviso rojo al lado de "Más" con las facturas de llenados por conciliar.
  const puedeConciliar = !esSoloVer(profile) && (!!profile?.es_titular || !!profile?.permisos?.conciliacion_llenados);
  const porConciliar = puedeConciliar ? await contarLlenadosPorConciliarViejos(supabase) : 0;

  return (
    <TopbarClient
      nombre={nombre}
      nombreCompleto={nombreCompleto}
      correo={user.email}
      isAdmin={!!profile?.is_admin}
      esTitular={!!profile?.es_titular}
      permisos={profile?.permisos || {}}
      ordenMenu={profile?.orden_menu || null}
      menuPersonalizado={profile?.menu_personalizado || null}
      inicio={esTecnico(profile) ? "/tecnico" : "/dashboard"}
      porConciliar={porConciliar}
    />
  );
}
