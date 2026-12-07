import { NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

// V119 ("hay que arreglar el problema de raíz"): cada publicación en Vercel
// tiene también su propia dirección (gus-interno-xxxx-gus-3e58.vercel.app, y
// antes app-gus-dive-in-t-erno-xxxx…) que se queda para siempre con ESA
// versión. Si alguien guarda o instala el app desde una de esas, sigue viendo
// una versión vieja aunque subamos otras. Desde ahora, en las publicaciones de
// producción, cualquier dirección .vercel.app que no sea la principal manda a
// la principal (las maquetas se dejan). Las vistas previas de otras ramas no
// se tocan. Las direcciones de publicaciones anteriores a esta no tienen este
// código y siguen abriendo su versión.
// /auth (confirmar correo, cambiar contraseña) se deja terminar en la
// dirección donde empezó. Cuando esté app.gusdivecenter.com ("270. A", para
// más adelante), se cambia PRINCIPAL aquí y en lib/direccion.js.
const PRINCIPAL = String(process.env.NEXT_PUBLIC_DIRECCION_PRINCIPAL || "https://app-gus-dive-in-t-erno.vercel.app").replace(/\/+$/, "");
let HOST_PRINCIPAL = "";
try {
  HOST_PRINCIPAL = new URL(PRINCIPAL).host.toLowerCase();
} catch {}
const ES_PRODUCCION = String(process.env.NEXT_PUBLIC_VERCEL_ENV || "") === "production";

export async function middleware(request) {
  const host = (request.headers.get("host") || "").toLowerCase();
  const ruta = request.nextUrl.pathname;
  if (ES_PRODUCCION && HOST_PRINCIPAL && host.endsWith(".vercel.app") && host !== HOST_PRINCIPAL && !ruta.startsWith("/maquetas") && !ruta.startsWith("/auth")) {
    return NextResponse.redirect(`${PRINCIPAL}${ruta}${request.nextUrl.search}`, 307);
  }
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
