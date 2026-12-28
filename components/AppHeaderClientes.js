import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, esTecnico, esSoloVer } from "@/lib/roles";
import TopbarClientes from "./TopbarClientes";
import NovedadesClientes from "./NovedadesClientes";
import AvisosEstado from "./AvisosEstado";
import { contarPorConciliarViejas } from "@/lib/conciliacion";

// Mismo split que AppHeader/TopbarClient (App Interno): esta parte trae
// el perfil en el servidor, TopbarClientes (cliente) dibuja el topbar.
// Ahora también trae permisos (para el link de Changelog) y
// orden_menu_clientes (para el drag & drop del menú, columna aparte de
// la de App Interno).
export default async function AppHeaderClientes() {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);

  if (!user) return null;

  const nombreCompleto = profile?.full_name || user.email;
  const nombre = nombreCompleto.split(" ")[0];

  // V147 (maqueta V187, pestaña 3): el aviso rojo "+N" al lado de "Más", solo
  // para quien puede conciliar (no el técnico).
  const puedeConciliar = !esTecnico(profile) && !esSoloVer(profile) && (!!profile?.es_titular || !!profile?.permisos?.equipos_clientes_conciliacion);
  const porConciliar = puedeConciliar ? await contarPorConciliarViejas(supabase) : 0;

  // V122 (maqueta V139, "2"): avisos arriba de la pantalla.
  return (
    <>
    <NovedadesClientes />
    <TopbarClientes
      nombre={nombre}
      nombreCompleto={nombreCompleto}
      correo={user.email}
      esTitular={!!profile?.es_titular}
      isAdmin={!!profile?.is_admin}
      permisos={profile?.permisos || {}}
      ordenMenuClientes={profile?.orden_menu_clientes}
      menuPersonalizadoClientes={profile?.menu_personalizado_clientes}
      inicio={esTecnico(profile) ? "/tecnico" : "/app-clientes"}
      porConciliar={porConciliar}
    />
    {/* V131 (maquetas V166–V169): cambios de estado, arriba hasta "Leído". */}
    <AvisosEstado />
    </>
  );
}
