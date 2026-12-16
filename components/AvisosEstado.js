"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// V131 (maquetas V166–V169, "hm ok"): cuando alguien le cambia el estado a una
// orden (a prueba hidrostática, a reparación, regresó, lista, verificada o
// entregada), a los demás les sale arriba, en cualquier pantalla de App
// Equipos de clientes, hasta que tocan "Leído" o "Ver orden" (o abren esa
// orden). Salen máximo 3; los demás esperan su turno. Son las mismas
// notificaciones de la campanita (tipo "estado", migration_120): leídas aquí,
// quedan leídas allá, y siguen guardadas en la campanita.
const MAX = 3;

export default function AvisosEstado() {
  const supabase = createClient();
  const router = useRouter();
  const pathname = usePathname();
  const [lista, setLista] = useState([]);

  async function cargar() {
    const { data, error } = await supabase
      .from("notificaciones")
      .select("id, titulo, texto, url, creado_en")
      .eq("app", "clientes")
      .eq("tipo", "estado")
      .is("leida_en", null)
      .order("creado_en", { ascending: false })
      .limit(30);
    if (!error) setLista(data || []);
  }

  async function marcar(ids) {
    if (!ids.length) return;
    setLista((l) => l.filter((n) => !ids.includes(n.id)));
    await supabase.from("notificaciones").update({ leida_en: new Date().toISOString() }).in("id", ids);
    window.dispatchEvent(new Event("gus-notificaciones"));
  }

  // Al abrir una orden, sus avisos quedan leídos.
  useEffect(() => {
    const m = String(pathname || "").match(/^\/app-clientes\/ordenes\/([0-9a-f-]{36})$/);
    if (!m) return;
    (async () => {
      const { data } = await supabase
        .from("notificaciones")
        .update({ leida_en: new Date().toISOString() })
        .eq("app", "clientes")
        .eq("tipo", "estado")
        .eq("url", `/app-clientes/ordenes/${m[1]}`)
        .is("leida_en", null)
        .select("id");
      if (data?.length) {
        setLista((l) => l.filter((n) => !data.some((d) => d.id === n.id)));
        window.dispatchEvent(new Event("gus-notificaciones"));
      }
    })();
  }, [pathname]);

  useEffect(() => {
    cargar();
    const t = setInterval(() => document.visibilityState === "visible" && cargar(), 60000);
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("gus-notificaciones-leidas", cargar);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("gus-notificaciones-leidas", cargar);
    };
  }, []);

  if (!lista.length) return null;
  const resto = lista.length - MAX;
  return (
    <div className="avisos-estado">
      {lista.slice(0, MAX).map((n) => (
        <div key={n.id} className="aviso-estado">
          <span className="aviso-estado-tx">
            <b>{n.titulo}</b>
            {n.texto && <small>{n.texto}</small>}
          </span>
          <span className="aviso-estado-bt">
            <button
              type="button"
              className="aviso-estado-ver"
              onClick={() => {
                marcar([n.id]);
                if (n.url) router.push(n.url);
              }}
            >
              Ver orden
            </button>
            <button type="button" className="aviso-estado-leido" onClick={() => marcar([n.id])}>
              Leído
            </button>
          </span>
        </div>
      ))}
      {resto > 0 && (
        <div className="aviso-estado-mas">
          y {resto} aviso{resto === 1 ? "" : "s"} más en la campanita
        </div>
      )}
    </div>
  );
}
