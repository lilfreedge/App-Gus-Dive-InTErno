import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireInterno, esSoloVer } from "@/lib/roles";
import AppHeader from "@/components/AppHeader";
import Breadcrumb from "@/components/Breadcrumb";
import { todasLasFilas } from "@/lib/todas-las-filas";
import ConciliacionLlenadosClient from "./conciliacion-llenados-client";

// V145 (maqueta V183 pestaña 4 y maqueta V184 pestaña 2, "sí"): App Interno ›
// Más › Conciliación. Los llenados facturados, juntos por No. de factura, para
// revisar cada factura en ADM y conciliarla (con notas). Permiso propio:
// "conciliacion_llenados". Necesita migration_127.sql (todo_v145); sin el SQL
// se ven las facturas pero no se puede conciliar ni poner notas.
const COLUMNAS = "id, created_at, tipo_gas, cantidad, nota, nombre_usuario_snapshot, facturado, factura_no";

export default async function ConciliacionLlenadosPage() {
  const supabase = createClient();
  const { profile } = await requireInterno(supabase, "conciliacion_llenados");

  const [llenados, { data: conciliaciones, error: sinSQL }] = await Promise.all([
    todasLasFilas(supabase, "llenados_tanques", (q) => q.select(COLUMNAS).order("created_at", { ascending: true }).order("id")),
    supabase.from("llenados_conciliacion").select("factura, conciliada_en, conciliada_por_nombre, notas"),
  ]);
  const faltaSQL = !!sinSQL;

  return (
    <div>
      <AppHeader />
      <div className="page" style={{ paddingTop: 24 }}>
        <Link href="/mas" className="back-link">
          ← Volver
        </Link>
        <Breadcrumb items={[{ label: "Más", href: "/mas" }, { label: "Conciliación" }]} />
        <h1 className="page-title">Conciliación de llenados</h1>
        <p className="hint-text" style={{ marginTop: -4, marginBottom: 12 }}>
          Cada factura con sus llenados. Revísala en ADM y concíliala.
        </p>
        {faltaSQL && (
          <div className="card aviso-box" style={{ marginBottom: 12 }}>
            Falta correr en Supabase el SQL de la V145 (todo_v145_una_sola_vez.sql). Mientras tanto se ven las facturas, pero no se pueden conciliar ni ponerles notas.
          </div>
        )}
        <ConciliacionLlenadosClient
          llenados={llenados}
          conciliacionesIniciales={conciliaciones || []}
          faltaSQL={faltaSQL}
          soloVer={esSoloVer(profile)}
        />
      </div>
    </div>
  );
}
