"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconUsers, IconTiendaTanque, IconBuzos, IconAlquiler, IconEstudiantes, IconClipboard } from "@/components/icons";

const PERMISOS_DEFAULT_LOCAL = {
  equipos_clientes: false,
  acceso_app_interno: false,
  // V35: acceso a Viajes/Buceos (migration_69.sql).
  acceso_viajes: false,
  // V37: acceso a Alquiler (migration_70.sql).
  acceso_alquiler: false,
  // V134: Inventario ADMcloud (migration_122.sql).
  acceso_inventario: false,
  // Control Estudiantes (migration_78.sql).
  acceso_estudiantes: false,
  // V70 (pedido explícito: "una opción para poder dar un acceso especial
  // que solo será para ver... no podrá hacer nada solamente ver, no
  // podrá darle a ningún botón"): no abre apps nuevas (sigue viendo solo
  // las de arriba que ya tenga marcadas), solo apaga los botones de
  // crear/editar/borrar dentro de ellas (lib/roles.js, tieneAcceso).
  solo_ver: false,
};

// Tabla de accesos por app (26-sep-2026) -- mismo patrón de togglePermiso
// que ya usan permisos-client.js (App Clientes) y lista-client.js (App
// Interno), pero acotada a las 2 columnas que deciden qué tarjetas se ven
// en /espacio. El Titular no se lista con checkboxes -- siempre tiene
// acceso a las dos, sin importar este valor (lib/roles.js -> tieneAcceso).
export default function AccesosClient({ perfiles, miId, roles = [] }) {
  const router = useRouter();
  const supabase = createClient();
  const [loadingId, setLoadingId] = useState(null);

  const [error, setError] = useState("");
  const rolesInterno = roles.filter((r) => r.app === "interno");
  const rolesClientes = roles.filter((r) => r.app === "clientes");

  async function guardar(perfil, cambios) {
    setLoadingId(perfil.id);
    setError("");
    const { error: err } = await supabase.from("profiles").update(cambios).eq("id", perfil.id);
    setLoadingId(null);
    if (err) setError(err.message || "No se pudo guardar.");
    router.refresh();
  }

  async function togglePermiso(perfil, clave, valor) {
    const permisos = { ...PERMISOS_DEFAULT_LOCAL, ...(perfil.permisos || {}), [clave]: valor };
    await guardar(perfil, { permisos });
  }

  // V128 (maqueta V165, "1. sí y pon regla de que administrador y solo ver no
  // pueden estar encendidos al mismo tiempo"): Administrador vale para todas
  // las apps (le quita el rol de App Interno y de Equipos de clientes, como en
  // Administración) y apaga "Solo ver"; con Administrador, "Solo ver" no se
  // puede prender.
  async function cambiarAdmin(perfil, valor) {
    if (valor) {
      const permisos = { ...PERMISOS_DEFAULT_LOCAL, ...(perfil.permisos || {}), solo_ver: false };
      await guardar(perfil, { is_admin: true, rol_interno_id: null, rol_clientes_id: null, permisos });
    } else {
      await guardar(perfil, { is_admin: false });
    }
  }
  // El rol de una app (al escogerlo, la base le copia sus accesos, igual que en
  // Administración). "Usuario" = sin rol, con sus permisos sueltos.
  const cambiarRol = (perfil, campo, valor) => guardar(perfil, { [campo]: valor === "usuario" ? null : valor });

  function selectorRol(p, campo, lista) {
    if (p.is_admin) {
      return (
        <select className="acc-rol" disabled>
          <option>Administrador</option>
        </select>
      );
    }
    if (!lista.length) return null;
    const actual = p[campo] && lista.some((r) => r.id === p[campo]) ? p[campo] : "usuario";
    return (
      <select className="acc-rol" aria-label="Rol" value={actual} disabled={loadingId === p.id} onChange={(e) => cambiarRol(p, campo, e.target.value)}>
        <option value="usuario">Usuario</option>
        {lista.map((r) => (
          <option key={r.id} value={r.id}>
            {r.nombre}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div style={{ overflowX: "auto" }}>
      {error && <div className="error-box" style={{ marginTop: 0, marginBottom: 12 }}>{error}</div>}
      <table className="perm-table">
        <thead>
          <tr>
            <th>Usuario</th>
            <th title="App Equipos de clientes">
              <IconUsers size={15} style={{ display: "block", margin: "0 auto 3px" }} />
              Equipos de clientes
            </th>
            <th title="Control Estudiantes">
              <IconEstudiantes size={15} style={{ display: "block", margin: "0 auto 3px" }} />
              Control Estudiantes
            </th>
            <th title="App Interno">
              <IconTiendaTanque size={15} style={{ display: "block", margin: "0 auto 3px" }} />
              App Interno
            </th>
            <th title="Buceos">
              <IconBuzos size={15} style={{ display: "block", margin: "0 auto 3px" }} />
              Buceos
            </th>
            <th title="Alquiler">
              <IconAlquiler size={15} style={{ display: "block", margin: "0 auto 3px" }} />
              Alquiler
            </th>
            <th title="Inventario ADMcloud (herramienta)">
              <IconClipboard size={15} style={{ display: "block", margin: "0 auto 3px" }} />
              Inventario ADMcloud
            </th>
          </tr>
        </thead>
        <tbody>
          {perfiles.map((p) => {
            if (p.es_titular) {
              return (
                <tr key={p.id}>
                  <td>
                    {p.full_name}
                    <span className="role-tag role-tag-titular">Titular</span>
                  </td>
                  <td>—</td>
                  <td>—</td>
                  <td>—</td>
                  <td>—</td>
                  <td>—</td>
                  <td>—</td>
                </tr>
              );
            }

            const permisos = { ...PERMISOS_DEFAULT_LOCAL, ...(p.permisos || {}) };
            return (
              <tr key={p.id}>
                {/* V125 (maqueta V161, "B"): "Solo ver" es de la persona, no de una
                    app: va debajo de su nombre, con un interruptor. */}
                <td>
                  {p.full_name}
                  {p.id === miId && <span className="tag-tu">Tú</span>}
                  {p.is_admin && <span className="acc-solo-chip acc-admin-chip">Administrador</span>}
                  {permisos.solo_ver && !p.is_admin && <span className="acc-solo-chip">Solo ver</span>}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!!p.is_admin}
                    className={`acc-solo${p.is_admin ? " on" : ""}`}
                    disabled={loadingId === p.id}
                    onClick={() => cambiarAdmin(p, !p.is_admin)}
                  >
                    <i aria-hidden="true" />
                    Administrador
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!!permisos.solo_ver && !p.is_admin}
                    className={`acc-solo${permisos.solo_ver && !p.is_admin ? " on" : ""}`}
                    disabled={loadingId === p.id || !!p.is_admin}
                    title={p.is_admin ? "Un Administrador no puede tener Solo ver" : undefined}
                    onClick={() => togglePermiso(p, "solo_ver", !permisos.solo_ver)}
                  >
                    <i aria-hidden="true" />
                    Solo ver
                  </button>
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!permisos.equipos_clientes}
                    disabled={loadingId === p.id}
                    onChange={(e) => togglePermiso(p, "equipos_clientes", e.target.checked)}
                  />
                  {permisos.equipos_clientes && selectorRol(p, "rol_clientes_id", rolesClientes)}
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!permisos.acceso_estudiantes}
                    disabled={loadingId === p.id}
                    onChange={(e) => togglePermiso(p, "acceso_estudiantes", e.target.checked)}
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!permisos.acceso_app_interno}
                    disabled={loadingId === p.id}
                    onChange={(e) => togglePermiso(p, "acceso_app_interno", e.target.checked)}
                  />
                  {permisos.acceso_app_interno && selectorRol(p, "rol_interno_id", rolesInterno)}
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!permisos.acceso_viajes}
                    disabled={loadingId === p.id}
                    onChange={(e) => togglePermiso(p, "acceso_viajes", e.target.checked)}
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!permisos.acceso_alquiler}
                    disabled={loadingId === p.id}
                    onChange={(e) => togglePermiso(p, "acceso_alquiler", e.target.checked)}
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!permisos.acceso_inventario}
                    disabled={loadingId === p.id}
                    onChange={(e) => togglePermiso(p, "acceso_inventario", e.target.checked)}
                    aria-label="Inventario ADMcloud"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hint-text" style={{ marginTop: 10 }}>
        Administrador: puede todo en todas las apps (no puede tener Solo ver). Solo ver: puede entrar y mirar, pero no cambiar nada, en todas las apps. Los roles se crean en la Administración de cada app.
      </p>
    </div>
  );
}
