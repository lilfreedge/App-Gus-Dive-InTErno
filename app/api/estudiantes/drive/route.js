import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getProfileYUser, esSoloVer } from "@/lib/roles";
import { permisosEst } from "@/lib/estudiantes/modelo";
import { buscarPorDoc, celCoincide, tokenMenorValido } from "@/lib/estudiantes/servidor";
import { copiarPersona, driveActivo } from "@/lib/estudiantes/drive";
import { origenDe } from "@/lib/direccion";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Bajar los archivos y mandarlos al Drive puede tardar unos segundos.
export const maxDuration = 60;

// V121 (maqueta V126, "4"): pone en el Drive la copia de los documentos de
// una persona (lib/estudiantes/drive.js). Lo llaman solos, sin botón:
//  - el link del estudiante, después de subir algo o de registrarse
//    (con su cédula y su celular, o el permiso de un menor);
//  - el app, después de que alguien del equipo sube algo en la ficha
//    (con su sesión: { estudianteId }), y "Reintentar" en la ficha.
// Al link nunca se le devuelve el link de la carpeta.
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  if (!driveActivo()) return NextResponse.json({ apagado: true });
  const s = createServiceClient();

  if (body.estudianteId) {
    const supabase = createClient();
    const { user, profile } = await getProfileYUser(supabase);
    // V129: con "Solo ver" no se hace nada.
    if (esSoloVer(profile)) return NextResponse.json({ error: "Con \"Solo ver\" no se puede hacer esto." }, { status: 403 });
    const p = permisosEst(profile);
    if (!user || !(p.estudiantes || p.pagos || p.documentos || p.almacen)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    // Con la sesión de quien lo pide: si no puede ver ese estudiante, no sale.
    const { data: est } = await supabase.from("est_estudiantes").select("buzo_id").eq("id", String(body.estudianteId)).maybeSingle();
    if (!est?.buzo_id) return NextResponse.json({ error: "No se encontró el estudiante." }, { status: 404 });
    const r = await copiarPersona(s, est.buzo_id, origenDe(request));
    return NextResponse.json(r, { status: r.error ? 500 : 200 });
  }

  let buzoId = null;
  if (body.buzoId) {
    if (tokenMenorValido(body.buzoId, body.token)) buzoId = String(body.buzoId);
  } else {
    const b = await buscarPorDoc(s, body.tipoDoc === "pasaporte" ? "pasaporte" : "cedula", body.doc);
    if (b && celCoincide(b, body.cel)) buzoId = b.id;
  }
  if (!buzoId) return NextResponse.json({ error: "No pudimos confirmar los datos." }, { status: 400 });
  const r = await copiarPersona(s, buzoId, origenDe(request));
  return NextResponse.json({ ok: !r.error });
}
