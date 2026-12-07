import { readFileSync } from "fs";

// V119 (maqueta V120, "262. B"): la versión del app (la primera entrada del
// Changelog) se lee aquí al armar el app, así la línea "Versión V119 · …" de
// abajo de cada pantalla sale sola, sin ponerla a mano.
let versionApp = "";
let fechaVersion = "";
try {
  const texto = readFileSync(new URL("./app/changelog/changelog-client.js", import.meta.url), "utf8");
  const m = texto.match(/version:\s*"([^"]+)",\s*\n\s*fecha:\s*"([^"]+)"/);
  if (m) {
    versionApp = m[1];
    fechaVersion = m[2];
  }
} catch {}

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_VERSION_APP: versionApp,
    NEXT_PUBLIC_VERSION_FECHA: fechaVersion,
    // V119: para que el middleware sepa si es la publicación de producción
    // (solo ahí manda las direcciones viejas de Vercel a la principal).
    NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV || "",
  },
};

export default nextConfig;
