import Link from "next/link";
import { tipoEquipoLabel } from "@/lib/tipo-equipo";
import { estadoCortoOrden, numeroOrden } from "@/lib/ordenes-cliente";

// V122 (maqueta V143, "2. 3"): dentro de la orden, las órdenes abiertas del
// mismo cliente y cuántas están listas, para entregarle todo junto. En las
// órdenes ya listas para entregar sigue el aviso de siempre (AvisoOtraOrden).
export default function OrdenesDelCliente({ orden, ordenes, ajustes }) {
  if (!orden || !ordenes || ordenes.length < 2) return null;
  const filas = ordenes.map((x) => ({ x, e: estadoCortoOrden(x, ajustes) }));
  const listas = filas.filter((f) => f.e.lista).length;
  const total = ordenes.length;
  return (
    <div className="odc" role="note">
      <b className="odc-t">
        Para entregarle todo junto: {listas} de {total} listas
      </b>
      <div className="odc-barra" aria-hidden="true">
        <i style={{ width: `${Math.round((100 * listas) / total)}%` }} />
      </div>
      {filas.map(({ x, e }) => {
        const esta = x.id === orden.id;
        return (
          <div key={x.id} className="odc-fila">
            <span>
              <span className={`odc-punto ${e.punto}`} aria-hidden="true" />
              {esta ? (
                <b>No. {numeroOrden(x)}</b>
              ) : (
                <Link href={`/app-clientes/ordenes/${x.id}`}>No. {numeroOrden(x)}</Link>
              )}{" "}
              {tipoEquipoLabel(x.tipo_equipo, x.tipo_equipo_otro)}
            </span>
            <span className="odc-donde">{esta ? `esta orden · ${e.texto}` : e.texto}</span>
          </div>
        );
      })}
    </div>
  );
}
