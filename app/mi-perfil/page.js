import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProfileYUser, tieneAcceso } from "@/lib/roles";
import HeaderSimple from "@/components/HeaderSimple";
import EditarTelefono from "@/components/EditarTelefono";
import PreferenciasApariencia from "@/components/PreferenciasApariencia";
import PersonalizarMenu from "@/components/PersonalizarMenu";
import PersonalizarMenuClientes from "@/components/PersonalizarMenuClientes";
import MiActividad from "@/components/MiActividad";
import MiActividadClientes from "@/components/MiActividadClientes";
import { atajosPermitidos } from "@/lib/nav";
import PerfilForm from "@/app/perfil/form-client";

export const dynamic = "force-dynamic";

// V124 (maqueta V160, "9. ok"): un solo "Mi Perfil". Su lugar principal es la
// pantalla de los apps (la tuerca del selector), y la tuerca de cada app abre
// esta misma página en la pestaña de ese app (?app=…), con "← Volver" a ese app.
// Arriba "Mis datos" (sirven para todos los apps); abajo una pestaña por cada
// app al que la persona tiene acceso, con lo de ese app: el menú personalizado
// y "Mi actividad" (lo último que hizo ahí). Las páginas viejas (/perfil y
// /app-clientes/perfil) se quedan; el técnico sigue usando la suya.
const APPS = [
  { k: "interno", t: "App Interno", acceso: "acceso_app_interno", inicio: "/dashboard" },
  { k: "clientes", t: "Equipos de clientes", acceso: "equipos_clientes", inicio: "/app-clientes" },
  { k: "estudiantes", t: "Control Estudiantes", acceso: "acceso_estudiantes", inicio: "/control-estudiantes" },
  { k: "buceos", t: "Buceos", acceso: "acceso_viajes", inicio: "/viajes-buceos" },
  { k: "alquiler", t: "Alquiler", acceso: "acceso_alquiler", inicio: "/alquiler" },
];
// Las bitácoras de los apps nuevos: tabla y columna de quién lo hizo.
const BITACORAS = { estudiantes: ["est_bitacora", "user_id"], buceos: ["viajes_bitacora", "quien_id"], alquiler: ["alq_bitacora", "user_id"] };

const cuando = (iso) =>
  new Date(iso).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function MiPerfilPage({ searchParams }) {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  const apps = APPS.filter((a) => profile?.es_titular || tieneAcceso(profile, a.acceso));
  const pedida = String(searchParams?.app || "");
  const desde = APPS.find((a) => a.k === String(searchParams?.desde || pedida));
  const sel = apps.find((a) => a.k === pedida) || apps[0] || null;
  const volver = desde ? { href: desde.inicio, t: `← Volver a ${desde.t}` } : { href: "/espacio", t: "← Volver a los apps" };
  const enlace = (k) => `/mi-perfil?app=${k}${desde ? `&desde=${desde.k}` : ""}`;

  // Lo de la pestaña escogida.
  let actividadInterno = null;
  let actividadClientes = null;
  let actividadNueva = null;
  if (sel?.k === "interno") {
    const [{ data: s }, { data: l }] = await Promise.all([
      supabase.from("salidas").select("id, folio, articulo, motivo, cantidad, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(15),
      supabase.from("llenados_tanques").select("id, folio, tipo_gas, cantidad, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(15),
    ]);
    actividadInterno = [...(s || []).map((x) => ({ ...x, tipo: "salida" })), ...(l || []).map((x) => ({ ...x, tipo: "llenado" }))].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 20);
  } else if (sel?.k === "clientes") {
    const [{ data: o }, { data: c }, { data: e }] = await Promise.all([
      supabase.from("ordenes_equipos").select("id, folio, cliente_nombre_snapshot, tipo_equipo, tipo_equipo_otro, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(15),
      supabase.from("clientes_equipos").select("id, nombre, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(15),
      supabase.from("equipos_del_cliente").select("id, tipo_equipo, tipo_equipo_otro, marca, modelo, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(15),
    ]);
    actividadClientes = [...(o || []).map((x) => ({ ...x, tipo: "orden" })), ...(c || []).map((x) => ({ ...x, tipo: "cliente" })), ...(e || []).map((x) => ({ ...x, tipo: "equipo" }))].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 20);
  } else if (sel && BITACORAS[sel.k]) {
    const [tabla, col] = BITACORAS[sel.k];
    const { data } = await supabase.from(tabla).select("id, texto, despues, creado_en").eq(col, user.id).order("creado_en", { ascending: false }).limit(20);
    actividadNueva = data || [];
  }

  return (
    <div>
      <HeaderSimple nombre={(profile?.full_name || "").split(" ")[0]} esTitular={!!profile?.es_titular} />
      <div className="page" style={{ paddingTop: 20 }}>
        <Link href={volver.href} className="back-link">
          {volver.t}
        </Link>
        <h1 className="page-title">Mi Perfil</h1>

        <div className="section-title" style={{ marginTop: 6 }}>
          Mis datos <span className="hint-text" style={{ fontWeight: 600 }}>(sirven para todos los apps)</span>
        </div>
        <PerfilForm userId={user.id} nombreActual={profile?.full_name || ""} correo={user.email} />
        <div className="card" style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--texto-suave)", marginBottom: 4 }}>WhatsApp</div>
          <EditarTelefono perfilId={user.id} telefono={profile?.telefono || ""} />
          <div className="hint-text" style={{ marginTop: 6 }}>
            Tu número, por si hace falta contactarte.
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <PreferenciasApariencia />
        </div>

        {apps.length > 0 && (
          <>
            <div className="section-title" style={{ marginTop: 24 }}>
              En cada app
            </div>
            <div className="mp-tabs">
              {apps.map((a) => (
                <Link key={a.k} href={enlace(a.k)} className={a.k === sel?.k ? "on" : ""} replace scroll={false}>
                  {a.t}
                </Link>
              ))}
            </div>

            {sel?.k === "interno" && (
              <>
                <MiActividad actividad={actividadInterno || []} />
                {atajosPermitidos({ esTitular: !!profile?.es_titular, permisos: profile?.permisos }).length > 0 && (
                  <>
                    <div className="section-title" style={{ marginTop: 20 }}>
                      Personalizar mi menú
                    </div>
                    <div className="card">
                      <PersonalizarMenu menuInicial={profile?.menu_personalizado} esTitular={!!profile?.es_titular} permisos={profile?.permisos || {}} />
                    </div>
                  </>
                )}
              </>
            )}
            {sel?.k === "clientes" && (
              <>
                <MiActividadClientes actividad={actividadClientes || []} />
                <div className="section-title" style={{ marginTop: 20 }}>
                  Personalizar mi menú
                </div>
                <div className="card">
                  <PersonalizarMenuClientes menuInicial={profile?.menu_personalizado_clientes} atajosInicioInicial={profile?.atajos_inicio_clientes} />
                </div>
              </>
            )}
            {actividadNueva && (
              <div className="card">
                <b>Mi actividad</b>
                <div className="hint-text" style={{ margin: "2px 0 8px" }}>
                  Lo último que hiciste en {sel.t}.
                </div>
                {actividadNueva.length ? (
                  actividadNueva.map((x) => (
                    <div key={x.id} className="mp-act">
                      <span>{cuando(x.creado_en)}</span>
                      <span>
                        {x.texto}
                        {x.despues ? ` · ${x.despues}` : ""}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="hint-text">Todavía no hay nada.</div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
