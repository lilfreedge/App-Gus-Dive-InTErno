"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Breadcrumb from "@/components/Breadcrumb";

// V122 (maqueta V140, "1. ok B"): "Volver" regresa a donde estabas.
// Desde el Inicio (?desde=inicio) dice "Volver al Inicio" y la miga de pan no
// pasa por Registro de Órdenes. Desde Registro (?desde=registro), o sin saber
// de dónde (campanita, cliente, historial), queda como antes: Registro.
// Se recuerda en esta pestaña por orden, para que al volver de "Actualizar
// estado", Bitácora o Reporte siga diciendo lo mismo.
const CLAVE = (id) => `gus-ficha-desde:${id}`;

export default function CabeceraFichaOrden({ ordenId, numero, desde }) {
  const [origen, setOrigen] = useState(desde === "inicio" ? "inicio" : "registro");

  useEffect(() => {
    try {
      if (desde === "inicio" || desde === "registro") {
        sessionStorage.setItem(CLAVE(ordenId), desde);
        setOrigen(desde);
      } else if (sessionStorage.getItem(CLAVE(ordenId)) === "inicio") {
        setOrigen("inicio");
      }
    } catch {}
  }, [ordenId, desde]);

  const delInicio = origen === "inicio";
  return (
    <>
      <Link href={delInicio ? "/app-clientes" : "/app-clientes/ordenes"} className="back-link">
        {delInicio ? "← Volver al Inicio" : "← Volver"}
      </Link>
      <Breadcrumb
        items={[
          { label: "App Equipos de clientes", href: "/app-clientes" },
          ...(delInicio ? [] : [{ label: "Registro de Órdenes", href: "/app-clientes/ordenes" }]),
          { label: `No. ${numero}` },
        ]}
      />
    </>
  );
}
