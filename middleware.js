import { NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

// V119 ("hay que arreglar el problema de raíz"): cada publicación en Vercel
// tiene también su propia dirección (app-gus-dive-in-t-erno-xxxx.vercel.app)
// que se queda para siempre con ESA versión. Si alguien guarda o instala el app
// desde una de esas, sigue viendo una versión vieja aunque subamos otras. Desde
// ahora, esas direcciones mandan a la principal (las maquetas se dejan, se ven
// en el link de vista previa). Las direcciones de publicaciones anteriores a
// esta no tienen este código: esas se cierran en Vercel (Deployment Protection).
const PRINCIPAL = String(process.env.NEXT_PUBLIC_DIRECCION_PRINCIPAL || "https://app-gus-dive-in-t-erno.vercel.app").replace(/\/+$/, "");
const PREFIJO_VIEJO = "app-gus-dive-in-t-erno-";

export async function middleware(request) {
  const host = (request.headers.get("host") || "").toLowerCase();
  const ruta = request.nextUrl.pathname;
  if (host.startsWith(PREFIJO_VIEJO) && host.endsWith(".vercel.app") && !ruta.startsWith("/maquetas")) {
    return NextResponse.redirect(`${PRINCIPAL}${ruta}${request.nextUrl.search}`, 307);
  }
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
