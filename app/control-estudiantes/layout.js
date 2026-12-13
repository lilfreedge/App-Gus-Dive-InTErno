import { Suspense } from "react";
import { redirect } from "next/navigation";
import LoadingLogo from "@/components/LoadingLogo";
import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, tieneAcceso } from "@/lib/roles";
import { permisosEst } from "@/lib/estudiantes/modelo";
import EstudiantesApp from "@/components/estudiantes/EstudiantesApp";

export const dynamic = "force-dynamic";

// Control Estudiantes (migration_78.sql). Todas las pantallas de
// /control-estudiantes/... las dibuja EstudiantesApp; aquí solo se revisa el
// acceso y se arman los permisos de quien entra.
// V119 (nota 7-dic: "los loading screens no se están viendo"; "296. sí"): la
// revisión de la cuenta se hacía aquí, en el layout, y el loading.js de esta
// misma carpeta no cubre el layout: mientras tanto se quedaba la pantalla de
// antes. Ahora la revisión va dentro de un Suspense con la misma pantalla de
// carga amarilla (con el pulso del logo), y después EstudiantesApp la sigue
// enseñando mientras bajan los datos.
export default function EstudiantesLayout() {
  return (
    <Suspense fallback={<LoadingLogo fondo="#f6ce46" src="/logo-gus-estudiantes-transparente.png" />}>
      <EstudiantesAdentro />
    </Suspense>
  );
}

async function EstudiantesAdentro() {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  if (!profile) redirect("/login");
  if (!tieneAcceso(profile, "acceso_estudiantes")) redirect("/espacio?elegir=1");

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
  return <EstudiantesApp p={permisosEst(profile)} yo={yo} />;
}
