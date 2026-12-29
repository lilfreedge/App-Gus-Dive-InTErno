import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePermisoClientes, esSoloVer } from "@/lib/roles";
import AppHeaderClientes from "@/components/AppHeaderClientes";
import Breadcrumb from "@/components/Breadcrumb";
import { todasLasFilas } from "@/lib/todas-las-filas";
import { admConfigurado } from "@/lib/adm";
import { ajustesBot } from "@/lib/bot-revisar";
import ConciliacionClient from "./conciliacion-client";

// V139: Más › Conciliación (maqueta V181). Las órdenes entregadas, para revisar
// una por una contra la factura de ADM: "Por conciliar" y "Conciliadas".
// Necesita migration_124.sql (todo_v139_una_sola_vez.sql); sin el SQL se ve la
// lista pero no se puede conciliar.
const COLUMNAS =
  "id, folio, no_orden_fisico, cliente_nombre_snapshot, tipo_equipo, tipo_equipo_otro, equipo_marca_snapshot, equipo_modelo_snapshot, fecha_entrega_cliente, factura, cotizacion, repuestos_usados_detalle, repuestos_usados";

export default async function ConciliacionPage() {
  const supabase = createClient();
  const { profile } = await requirePermisoClientes(supabase, "equipos_clientes_conciliacion", "/app-clientes/mas");

  const { error: sinSQL } = await supabase.from("ordenes_equipos").select("conciliada_en").limit(1);
  const faltaSQL = !!sinSQL;
  // V145: notas de conciliación (migration_127); sin ese SQL, todo lo demás sigue igual.
  const { error: sinNotas } = faltaSQL ? { error: true } : await supabase.from("ordenes_equipos").select("conciliacion_notas").limit(1);
  const faltaNotas = !!sinNotas;
  // V151: Bot Gus (migration_129). Mientras no esté conectado con ADM (los datos van en
  // Vercel) o falte el SQL, la caja solo la ve el Titular; con Solo ver no sale.
  const soloVer = esSoloVer(profile);
  let bot = null;
  if (!faltaSQL && !soloVer) {
    const [{ error: sinBot }, aj] = await Promise.all([supabase.from("ordenes_equipos").select("conciliacion_bot").limit(1), ajustesBot(createServiceClient())]);
    const faltaSQLDelBot = !!sinBot || !!aj.error;
    const configurado = admConfigurado();
    if (profile.es_titular || (configurado && !faltaSQLDelBot)) {
      bot = { configurado, faltaSQL: faltaSQLDelBot, esTitular: !!profile.es_titular, ajustes: aj.ajustes };
    }
  }
  const columnas = faltaSQL
    ? COLUMNAS
    : `${COLUMNAS}, conciliada_en, conciliada_por_nombre${faltaNotas ? "" : ", conciliacion_notas"}${bot && !bot.faltaSQL ? ", conciliacion_bot" : ""}`;
  const ordenes = await todasLasFilas(supabase, "ordenes_equipos", (q) =>
    q.select(columnas).eq("estado", "Entregado").order("fecha_entrega_cliente", { ascending: true, nullsFirst: true }).order("folio")
  );

  return (
    <div>
      <AppHeaderClientes />
      <div className="page" style={{ paddingTop: 24 }}>
        <Link href="/app-clientes/mas" className="back-link">
          ← Volver
        </Link>
        <Breadcrumb
          items={[
            { label: "App Equipos de clientes", href: "/app-clientes" },
            { label: "Más", href: "/app-clientes/mas" },
            { label: "Conciliación" },
          ]}
        />
        <h1 className="page-title">Conciliación</h1>
        <p className="hint-text" style={{ marginTop: -4, marginBottom: 12 }}>
          Las órdenes entregadas. Revisa en ADM que la factura tenga los códigos a cobrar de la orden y concíliala.
        </p>
        {faltaSQL && (
          <div className="card aviso-box" style={{ marginBottom: 12 }}>
            Falta correr en Supabase el SQL de la V139 (todo_v139_una_sola_vez.sql). Mientras tanto se ven las órdenes, pero no se pueden conciliar.
          </div>
        )}
        <ConciliacionClient ordenesIniciales={ordenes} faltaSQL={faltaSQL} faltaNotas={faltaNotas} soloVer={soloVer} bot={bot} />
      </div>
    </div>
  );
}
