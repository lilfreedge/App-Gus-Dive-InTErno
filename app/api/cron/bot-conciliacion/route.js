import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { todasLasFilas } from "@/lib/todas-las-filas";
import { admConfigurado, ErrorAdm } from "@/lib/adm";
import { ajustesBot, anotarProblema, COLUMNAS_BOT, FALLO_CLAVE, revisarFactura } from "@/lib/bot-revisar";
import { claveFacturaTexto, motivoSalto } from "@/lib/bot-conciliacion";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// V151 (maqueta V191, pestaña 3): Bot Gus revisa solo, de madrugada (vercel.json),
// si el Titular lo prendió. Primero las que nunca ha revisado o hace más tiempo;
// si no le da tiempo a todas, sigue la noche siguiente.
export async function GET(request) {
  const authHeader = request.headers.get("authorization");
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  // Solo de madrugada en RD: si alguien abre esta dirección de día, no hace nada.
  const hora = new Date(Date.now() - 4 * 3600 * 1000).getUTCHours();
  if (hora < 1 || hora > 5) return NextResponse.json({ ok: true, fuera_de_hora: true });
  const empezo = Date.now();
  const s = createServiceClient();
  const { ajustes, error } = await ajustesBot(s);
  if (error || !ajustes.de_noche || !admConfigurado()) return NextResponse.json({ ok: true, apagado: true });
  if (FALLO_CLAVE.test(ajustes.ultimo_error)) return NextResponse.json({ ok: false, problema: ajustes.ultimo_error });

  const pendientes = await todasLasFilas(s, "ordenes_equipos", (q) =>
    q.select(COLUMNAS_BOT).eq("estado", "Entregado").is("conciliada_en", null).order("fecha_entrega_cliente", { ascending: true, nullsFirst: true }).order("folio")
  );
  const facturas = new Map();
  for (const o of pendientes) {
    if (motivoSalto(o)) continue;
    const k = claveFacturaTexto(o.factura);
    const vista = String(o.conciliacion_bot?.revisada_en || "");
    const v = facturas.get(k);
    if (!v) facturas.set(k, { factura: o.factura, vista });
    else if (vista < v.vista) v.vista = vista;
  }
  const lista = [...facturas.values()].sort((a, b) => a.vista.localeCompare(b.vista));

  const revision = new Date().toISOString();
  let revisadas = 0;
  let problema = null;
  for (const f of lista) {
    if (Date.now() - empezo > 45000) break;
    try {
      await revisarFactura(s, f.factura, { revision, conciliar: ajustes.conciliar });
      revisadas += 1;
    } catch (e) {
      if (e instanceof ErrorAdm && !e.fatal) continue;
      problema = e instanceof ErrorAdm ? e.message : "No se pudo guardar la revisión.";
      console.error("bot-conciliacion:", e?.message || e);
      break;
    }
  }
  await anotarProblema(s, problema);
  return NextResponse.json({ ok: !problema, facturas: lista.length, revisadas, problema });
}
