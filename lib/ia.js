// La IA de Claude (Anthropic) para leer fotos: el horómetro (V37) y el lugar de
// nacimiento de la cédula (V123). Solo servidor. Necesita la llave
// ANTHROPIC_API_KEY en Vercel (la pone el Titular; nunca va en el código ni en
// el chat). ANTHROPIC_MODEL (opcional) escoge otro modelo.
//
// Los modelos cambian de nombre con el tiempo: si uno ya no existe en la cuenta
// se prueba el siguiente. V123: claude-sonnet-4-5 ya se retiró (30-nov-2026),
// por eso van primero los de la familia 5.5 (lista de platform.claude.com).
export const MODELOS_IA = () => [...new Set([process.env.ANTHROPIC_MODEL, "claude-haiku-5-5", "claude-haiku-4-5", "claude-sonnet-5-5"].filter(Boolean))];

export const hayIA = () => !!process.env.ANTHROPIC_API_KEY;

// contenido: lo que va en el mensaje (imagen o PDF + texto). Devuelve
// { ok: true, texto } o { ok: false, motivo: "sin_llave" | "llave" | "ia" | "tiempo" }.
export async function preguntarIA(contenido, { maxTokens = 40, espera = 25000, para = "ia" } = {}) {
  const llave = process.env.ANTHROPIC_API_KEY;
  if (!llave) return { ok: false, motivo: "sin_llave" };
  const ctrl = new AbortController();
  const corte = setTimeout(() => ctrl.abort(), espera);
  try {
    for (const modelo of MODELOS_IA()) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: modelo, max_tokens: maxTokens, messages: [{ role: "user", content: contenido }] }),
      });
      const cuerpo = await res.json().catch(() => ({}));
      if (res.ok) return { ok: true, texto: (cuerpo?.content || []).map((c) => c?.text || "").join(" ").trim() };
      const sinModelo = res.status === 404 || cuerpo?.error?.type === "not_found_error" || /model/i.test(cuerpo?.error?.message || "");
      console.error(`${para}: respuesta de la IA`, modelo, res.status, cuerpo?.error?.message);
      if (res.status === 401) return { ok: false, motivo: "llave" };
      if (!sinModelo) return { ok: false, motivo: "ia" };
    }
    return { ok: false, motivo: "ia" };
  } catch (e) {
    return { ok: false, motivo: e?.name === "AbortError" ? "tiempo" : "ia" };
  } finally {
    clearTimeout(corte);
  }
}
