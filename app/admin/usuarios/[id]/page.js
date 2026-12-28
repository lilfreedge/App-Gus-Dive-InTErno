import BotonEliminarCuenta from "@/components/BotonEliminarCuenta";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireTitular } from "@/lib/roles";
import AppHeader from "@/components/AppHeader";
import Breadcrumb from "@/components/Breadcrumb";
import { IconReport, IconCatalog, IconHistory, IconBook, IconShuffle, IconCompressor, IconEye, IconTankFill, IconWrench, IconReceipt, IconMail, IconEdit, IconTank, IconUsers, IconPackage, IconGauge, IconCalendar } from "@/components/icons";
import { formatFecha } from "@/lib/format";

const PERMISOS_DEFAULT = {
  reportes: false,
  catalogo: true,
  historial: false,
  changelog: false,
  manual: false,
  movimientos: false,
  facturacion: false,
  registrar_inspeccion: false,
  registrar_llenado: false,
  registrar_mantenimiento: false,
  registrar_hidrostatica: false,
  inspeccion_registrar: false,
  hidrostatica_registrar: false,
  mantenimiento_registrar: false,
  proximos_vencimientos: false,
  registrar_salida: false,
  rol_operativo: false,
  catalogo_codigo: false,
  catalogo_regulador: false,
  catalogo_tanque: false,
  compresores: false,
  compresor_mantenimiento_registrar: false,
  registrar_compresor: false,
  compresores_historial: false,
  correos_semanales: false,
  equipos_clientes: false,
  solicitudes_almacen: false,
  conciliacion_llenados: false,
  manuales_editar: false,
};

// Mismos íconos y etiquetas que la tabla de permisos (lista-client.js) --
// se muestran aquí como chips de "qué puede hacer" en la ficha del usuario.
const PERMISOS_LABELS = [
  // V30: mismo orden que "Usuarios y permisos" (lista-client.js,
  // SECCIONES): Salidas, Equipos, Movimientos, Más, menú ⚙.
  { clave: "registrar_salida", label: "Salidas", Icono: IconPackage },
  { clave: "registrar_llenado", label: "Llenados de tanque", Icono: IconTankFill },
  { clave: "facturacion", label: "Facturación de llenado", Icono: IconReceipt },
  { clave: "registrar_inspeccion", label: "Inspección visual (ver)", Icono: IconEye },
  { clave: "inspeccion_registrar", label: "Registrar inspección visual", Icono: IconEdit },
  { clave: "registrar_hidrostatica", label: "Pruebas hidrostáticas (ver)", Icono: IconGauge },
  { clave: "hidrostatica_registrar", label: "Registrar prueba hidrostática", Icono: IconEdit },
  { clave: "registrar_mantenimiento", label: "Mantenimiento de reguladores (ver)", Icono: IconWrench },
  { clave: "mantenimiento_registrar", label: "Registrar mantenimiento de regulador", Icono: IconEdit },
  { clave: "compresores", label: "Compresores (ver)", Icono: IconCompressor },
  { clave: "compresores_historial", label: "Ver historial de mantenimientos de compresores", Icono: IconEye },
  { clave: "compresor_mantenimiento_registrar", label: "Registrar mantenimiento de compresor", Icono: IconEdit },
  { clave: "registrar_compresor", label: "Registrar y editar compresor", Icono: IconCompressor },
  { clave: "movimientos", label: "Movimientos", Icono: IconShuffle },
  { clave: "catalogo", label: "Base de datos", Icono: IconCatalog },
  { clave: "catalogo_codigo", label: "Registrar código", Icono: IconEdit },
  { clave: "catalogo_regulador", label: "Registrar regulador", Icono: IconWrench },
  { clave: "catalogo_tanque", label: "Registrar tanque", Icono: IconTank },
  { clave: "proximos_vencimientos", label: "Próximos vencimientos", Icono: IconCalendar },
  { clave: "reportes", label: "Reportes", Icono: IconReport },
  { clave: "correos_semanales", label: "Correos semanales", Icono: IconMail },
  { clave: "solicitudes_almacen", label: "Solicitudes al almacén", Icono: IconPackage },
  { clave: "conciliacion_llenados", label: "Conciliación de llenados", Icono: IconReceipt },
  { clave: "historial", label: "Anulaciones y ediciones", Icono: IconHistory },
  { clave: "manuales_editar", label: "Agregar y quitar manuales", Icono: IconBook },
  { clave: "changelog", label: "Changelog", Icono: IconHistory },
  { clave: "manual", label: "Manual", Icono: IconBook },
  { clave: "equipos_clientes", label: "App Equipos de clientes", Icono: IconUsers },
];

function iniciales(nombre) {
  return (nombre || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";
}

// Ficha de un usuario: sus permisos, su actividad (cuántos movimientos de
// cada tipo registró) y datos básicos de la cuenta. Solo el Titular puede
// entrar aquí -- se llega tocando un nombre en Administración > Usuarios
// y permisos (V12: antes esa fila no llevaba a ningún lado).
export default async function FichaUsuarioPage({ params }) {
  const supabase = createClient();
  await requireTitular(supabase);

  const { data: perfil } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();

  if (!perfil) notFound();

  const permisos = { ...PERMISOS_DEFAULT, ...(perfil.permisos || {}) };

  // auth.users (correo, último acceso) no es accesible con el cliente
  // normal por RLS -- se pide con el cliente de servicio, ya protegido
  // arriba por requireTitular.
  let correo = null;
  let ultimoAcceso = null;
  try {
    const admin = createServiceClient();
    const { data } = await admin.auth.admin.getUserById(params.id);
    correo = data?.user?.email || null;
    ultimoAcceso = data?.user?.last_sign_in_at || null;
  } catch {
    // Sin SUPABASE_SERVICE_ROLE_KEY configurada (ej. entorno local) --
    // la ficha igual funciona, solo sin estos dos datos.
  }

  const [{ count: salidas }, { count: llenados }, { count: inspecciones }, { count: mantenimientos }] =
    await Promise.all([
      supabase.from("salidas").select("id", { count: "exact", head: true }).eq("user_id", params.id),
      supabase.from("llenados_tanques").select("id", { count: "exact", head: true }).eq("user_id", params.id),
      supabase
        .from("inspecciones_visuales")
        .select("id", { count: "exact", head: true })
        .eq("user_id", params.id)
        .then((r) => (r.error ? { count: 0 } : r)),
      supabase
        .from("mantenimientos_reguladores")
        .select("id", { count: "exact", head: true })
        .eq("user_id", params.id)
        .then((r) => (r.error ? { count: 0 } : r)),
    ]);

  // V31: rol creado en Administración › Roles (migration_61.sql).
  let nombreRol = null;
  if (perfil.rol_interno_id) {
    const { data: rol } = await supabase.from("roles_app").select("nombre").eq("id", perfil.rol_interno_id).maybeSingle();
    nombreRol = rol?.nombre || null;
  }
  const rolLabel = perfil.eliminado_en
    ? "Cuenta eliminada"
    : perfil.es_titular
    ? "Titular"
    : perfil.is_admin
    ? "Administrador"
    : nombreRol
    ? nombreRol
    : permisos.rol_operativo
    ? "Operativo"
    : "Usuario";
  const permisosActivos = perfil.es_titular
    ? []
    : PERMISOS_LABELS.filter((p) => permisos[p.clave]);

  return (
    <div>
      <AppHeader />
      <div className="page" style={{ paddingTop: 24 }}>
        <Link href="/admin/usuarios" className="back-link">
          ← Volver
        </Link>
        <Breadcrumb
          items={[{ label: "Administración", href: "/admin/usuarios" }, { label: perfil.full_name }]}
        />

        <div className="card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: "50%",
              background: "var(--azul)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: 18,
              flexShrink: 0,
            }}
          >
            {iniciales(perfil.full_name)}
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 16.5 }}>{perfil.full_name}</div>
            {correo && <div style={{ fontSize: 12.5, color: "var(--texto-suave)", marginTop: 1 }}>{correo}</div>}
            <span
              className={"role-tag" + (perfil.es_titular ? " role-tag-titular" : "")}
              style={!perfil.es_titular ? { background: "var(--superficie-suave)", color: "var(--azul-texto)" } : undefined}
            >
              {rolLabel}
            </span>
          </div>
        </div>

        <div className="section-title">Actividad</div>
        <div className="stat-row">
          <div className="stat-card">
            <div className="stat-value">{salidas || 0}</div>
            <div className="stat-label">Salidas registradas</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{llenados || 0}</div>
            <div className="stat-label">Tanques llenados</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{inspecciones || 0}</div>
            <div className="stat-label">Inspecciones</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{mantenimientos || 0}</div>
            <div className="stat-label">Mantenimientos</div>
          </div>
        </div>
        <Link
          href={`/reportes?usuario_id=${params.id}`}
          style={{ display: "block", textAlign: "center", fontSize: 12.5, fontWeight: 700, color: "var(--azul-claro)", textDecoration: "none", marginBottom: 6 }}
        >
          Ver todos sus movimientos →
        </Link>

        {!perfil.es_titular && (
          <>
            <div className="section-title">Permisos activos</div>
            <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {permisosActivos.length === 0 && (
                <span style={{ fontSize: 13, color: "var(--texto-suave)" }}>
                  No tiene ningún permiso activado todavía.
                </span>
              )}
              {permisosActivos.map((p) => (
                <span
                  key={p.clave}
                  className="badge"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    ...(p.clave === "correos_semanales"
                      ? { background: "var(--acento-fondo)", color: "var(--acento-texto)" }
                      : {}),
                  }}
                >
                  <p.Icono size={12} />
                  {p.label}
                </span>
              ))}
            </div>
          </>
        )}

        <div className="section-title">Cuenta</div>
        <table className="table-mini">
          <tbody>
            <tr>
              <td>Último acceso</td>
              <td>{ultimoAcceso ? formatFecha(ultimoAcceso) : "No disponible"}</td>
            </tr>
            <tr>
              <td>Usuario desde</td>
              <td>{perfil.created_at ? formatFecha(perfil.created_at) : "—"}</td>
            </tr>
            {perfil.eliminado_en && (
              <tr>
                <td>Cuenta eliminada</td>
                <td>{formatFecha(perfil.eliminado_en)}</td>
              </tr>
            )}
          </tbody>
        </table>
        {/* V31: eliminar la cuenta desde la app (solo Titular). */}
        {!perfil.es_titular && !perfil.eliminado_en && (
          <div style={{ marginTop: 18 }}>
            <BotonEliminarCuenta id={perfil.id} nombre={perfil.full_name} volverA="/admin/usuarios" />
          </div>
        )}
      </div>
    </div>
  );
}
