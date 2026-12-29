import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getProfileYUser, esSoloVer, tieneAcceso } from "@/lib/roles";
import { facturaValida } from "@/lib/conciliacion";
import { buscarFacturas, datosQueFaltan, ErrorAdm } from "@/lib/adm";
import { ajustesBot, anotarProblema, faltaSQLBot, MENSAJE_SQL_BOT, revisarFactura } from "@/lib/bot-revisar";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const no = (error, status = 400, extra = {}) => NextResponse.json({ error, ...extra }, { status });

// V151 (maqueta V191, aprobada el 28-dic): Bot Gus en Conciliación de Equipos de clientes.
//   { accion: "revisar", ordenId, revision } -> revisa la factura de esa orden (y las
//        que la comparten). La pantalla lo llama una factura a la vez: así se ve el
//        avance y se puede parar.
//   { accion: "guardar", de_noche, conciliar } -> ajustes (solo Titular).
//   { accion: "probar", factura } -> lee una factura de ADM y enseña lo que leyó (solo Titular).
export async function POST(request) {
  const supabase = createClient();
  const { user, profile } = await getProfileYUser(supabase);
  if (!user || !tieneAcceso(profile, "equipos_clientes_conciliacion") || esSoloVer(profile)) return no("No tienes permiso para esto.", 403);
  const body = await request.json().catch(() => ({}));
  const s = createServiceClient();

  try {
    if (body.accion === "revisar") {
      const { data: o, error } = await s.from("ordenes_equipos").select("id, factura, cotizacion").eq("id", String(body.ordenId || "")).maybeSingle();
      if (error) throw error;
      if (!o || !facturaValida(o.factura, o.cotizacion)) return NextResponse.json({ ordenes: [] });
      const { ajustes, faltaSQL } = await ajustesBot(s);
      if (faltaSQL) return no(MENSAJE_SQL_BOT, 400, { fatal: true });
      const revision = Number.isNaN(Date.parse(body.revision)) ? new Date().toISOString() : new Date(body.revision).toISOString();
      const { ordenes } = await revisarFactura(s, o.factura, { revision, conciliar: ajustes.conciliar });
      if (ajustes.ultimo_error) await anotarProblema(s, null);
      return NextResponse.json({ ordenes });
    }

    if (!profile.es_titular) return no("Solo el Titular puede cambiar esto.", 403);

    if (body.accion === "guardar") {
      const { error } = await s
        .from("bot_ajustes")
        .upsert({ id: true, de_noche: !!body.de_noche, conciliar: !!body.conciliar, actualizado_en: new Date().toISOString(), actualizado_por: profile.full_name || null });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (body.accion === "probar") {
      const faltan = datosQueFaltan();
      if (faltan.length) return no(`Falta en Vercel: ${faltan.join(", ")}.`);
      let numero = String(body.factura || "").trim();
      if (!numero) {
        const { data } = await s
          .from("ordenes_equipos")
          .select("factura, cotizacion")
          .eq("estado", "Entregado")
          .not("factura", "is", null)
          .order("fecha_entrega_cliente", { ascending: false, nullsFirst: false })
          .limit(30);
        numero = String((data || []).find((o) => facturaValida(o.factura, o.cotizacion))?.factura || "").trim();
      }
      if (!numero) return no("Escribe el número de una factura para probar.");
      const f = (await buscarFacturas(numero))[0];
      await anotarProblema(s, null); // ADM contestó: la clave está bien
      if (!f) return no(`Entré a ADM, pero no encontré la factura ${numero}.`);
      const avisos = [];
      if (!f.cliente) avisos.push("ADM no mandó el nombre del cliente.");
      if (!f.lineas.length) avisos.push("La factura no trae artículos.");
      else if (f.lineas.some((l) => !l.codigo)) avisos.push("Algún artículo vino sin código.");
      if (f.anulada === null) avisos.push("ADM no dice si la factura está anulada. Mientras tanto, el bot solo marca.");
      return NextResponse.json({ ok: true, numero: f.numero || numero, cliente: f.cliente, anulada: !!f.anulada, lineas: f.lineas.slice(0, 30), avisos, campos: avisos.length ? f.campos : "" });
    }

    return no("No entendí el pedido.");
  } catch (e) {
    if (e instanceof ErrorAdm && e.clave) await anotarProblema(s, e.message);
    if (e instanceof ErrorAdm) return no(e.message, 502, { fatal: e.fatal, campos: profile.es_titular && body.accion === "probar" ? e.campos || "" : "" });
    if (faltaSQLBot(e)) return no(MENSAJE_SQL_BOT, 400, { fatal: true });
    console.error("conciliacion-bot:", e?.message || e);
    return no("No se pudo revisar. Prueba otra vez.", 500, { fatal: true });
  }
}
