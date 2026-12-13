"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconUsers, IconTiendaTanque, IconBuzos, IconAlquiler, IconEstudiantes } from "@/components/icons";

const PERMISOS_DEFAULT_LOCAL = {
  equipos_clientes: false,
  acceso_app_interno: false,
  // V35: acceso a Viajes/Buceos (migration_69.sql).
  acceso_viajes: false,
  // V37: acceso a Alquiler (migration_70.sql).
  acceso_alquiler: false,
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
export default function AccesosClient({ perfiles, miId }) {
  const router = useRouter();
  const supabase = createClient();
  const [loadingId, setLoadingId] = useState(null);

  async function togglePermiso(perfil, clave, valor) {
    const permisos = { ...PERMISOS_DEFAULT_LOCAL, ...(perfil.permisos || {}), [clave]: valor };
    setLoadingId(perfil.id);
    await supabase.from("profiles").update({ permisos }).eq("id", perfil.id);
    setLoadingId(null);
    router.refresh();
  }

  return (
    <div style={{ overflowX: "auto" }}>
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
                  {permisos.solo_ver && <span className="acc-solo-chip">Solo ver</span>}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!!permisos.solo_ver}
                    className={`acc-solo${permisos.solo_ver ? " on" : ""}`}
                    disabled={loadingId === p.id}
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
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hint-text" style={{ marginTop: 10 }}>
        Solo ver: puede entrar y mirar, pero no cambiar nada. Vale en Equipos de clientes y App Interno.
      </p>
    </div>
  );
}
