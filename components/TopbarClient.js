"use client";

import FechaHoy from "@/components/FechaHoy";
import { textoAvisoLlenados } from "@/lib/conciliacion";
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { seccionesVisibles, ordenarSecciones, NAV_SECTIONS, SECCIONES_FIJAS } from "@/lib/nav";
import { useReorderDrag } from "@/lib/useReorderDrag";
import { IconLogout, IconGear, IconEdit, IconHistory, IconUsers, IconBook, IconShuffle } from "./icons";
import CampanaNotificaciones from "./CampanaNotificaciones";

export default function TopbarClient({
  nombre,
  nombreCompleto,
  correo,
  isAdmin,
  esTitular,
  permisos,
  ordenMenu,
  menuPersonalizado,
  inicio = "/dashboard",
  porConciliar = 0,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  // Orden del menú superior, reorganizable con drag & drop. "Inicio"
  // queda siempre fijo de primero (ordenarSecciones lo excluye del
  // reordenamiento); el resto arranca con el orden guardado por este
  // usuario en profiles.orden_menu, o el orden normal si nunca lo
  // cambió.
  const linksBase = useMemo(
    () => seccionesVisibles({ esTitular, permisos, menuPersonalizado }),
    [esTitular, permisos, menuPersonalizado]
  );
  const [links, setLinks] = useState(() => ordenarSecciones(linksBase, ordenMenu));

  useEffect(() => {
    setLinks(ordenarSecciones(linksBase, ordenMenu));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linksBase]);

  async function guardarOrden(nuevosLinks) {
    const orden = nuevosLinks.filter((l) => !SECCIONES_FIJAS.includes(l.href)).map((l) => l.href);
    await supabase.from("profiles").update({ orden_menu: orden }).eq("id", (await supabase.auth.getUser()).data.user.id);
  }

  // Arrastre manual con Pointer Events (lib/useReorderDrag.js) -- ver el
  // comentario ahí para el porqué (bug reportado en vivo con el drag &
  // drop nativo de HTML5, que un simple click con trackpad disparaba).
  const { sobreHref, getItemProps, onNavClickCapture } = useReorderDrag({
    fijos: SECCIONES_FIJAS,
    setLinks,
    guardarOrden,
  });

  useEffect(() => {
    function onClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function salir() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  // Operativo (V30): una sola pantalla -- sin botones en el menú de
  // arriba y, en el menú de ajustes, solo Mi Perfil y Cerrar sesión.
  const operativo = !esTitular && !!permisos?.rol_operativo;
  const rolLabel = esTitular ? "Titular" : operativo ? "Operativo" : isAdmin ? "Administrador" : "Usuario";
  // V31: el rol del Operativo puede darle Changelog/Manual también.
  const verChangelog = esTitular || permisos?.changelog;
  const verManual = esTitular || permisos?.manual;

  // V32: barra de color propio solo en App Interno (antes verde). V33: gris
  // grafito, porque "el verde se relaciona con nitrox"; idea del usuario: "la
  // parte de arriba sea gris pero que los botones sigan siendo azul". Solo el
  // fondo de la barra (.topbar-interno): los membretes de reportes/Informe/
  // PDF y los botones siguen con --azul.
  return (
    <div className="topbar topbar-interno">
      <div className="topbar-inner">
        <div>
          {/* V40: el logo lleva al inicio de donde estés (pedido explícito:
              "el logo de Gus arriba a la izquierda, cuando uno le da click,
              te lleva al inicio"). */}
          <Link href={inicio} className="topbar-logo-link" aria-label="Ir al inicio">
            <Image
              src="/logo-gus-icon.png"
              alt="Gus Dive"
              width={64}
              height={22}
              className="topbar-logo"
              priority
            />
          </Link>
          <div className="topbar-sub">
            Hola, {nombre}
            <FechaHoy />
          </div>
        </div>

        {/* V52: la campanita al lado del ⚙ (a todos, "29"). */}
        <div className="topbar-iconos">
        <CampanaNotificaciones
          app="interno"
          tecnico={!esTitular && !isAdmin && !!permisos?.rol_tecnico}
          puedeAdministrar={esTitular || isAdmin}
          rutaAdmin="/admin/avisos"
          rutaTodas="/notificaciones"
        />
        <div className="gear-wrap" ref={menuRef}>
          <button
            className="gear-btn"
            onClick={() => setOpen((o) => !o)}
            aria-label="Ajustes"
          >
            <IconGear size={18} />
          </button>
          {open && (
            <div className="settings-menu">
              <div className="settings-menu-who">
                <b>{nombreCompleto}</b>
                {correo} · {rolLabel}
              </div>
              <Link href="/mi-perfil?app=interno" className="settings-menu-link" onClick={() => setOpen(false)}>
                <IconEdit size={15} /> Mi Perfil
              </Link>
              {verChangelog && (
                <Link
                  href="/changelog"
                  className="settings-menu-link"
                  onClick={() => setOpen(false)}
                >
                  <IconHistory size={15} /> Changelog
                </Link>
              )}
              {verManual && (
                <Link
                  href="/manual"
                  className="settings-menu-link"
                  onClick={() => setOpen(false)}
                >
                  <IconBook size={15} /> Manual
                </Link>
              )}
              {esTitular && (
                <Link
                  href="/admin/usuarios"
                  className="settings-menu-link"
                  onClick={() => setOpen(false)}
                >
                  <IconUsers size={15} /> Administración
                  <span className="settings-menu-tag">TITULAR</span>
                </Link>
              )}
              <hr />
              {/* V34 (pedido explícito: "quita que se pueda cambiar de app.
                  El operario solo tendrá el acceso de app interno"): el
                  Operativo ya no ve "Cambiar de app". ?elegir=1 muestra el
                  selector aunque la persona entre directo a su área. */}
              {!operativo && (
                <Link href="/espacio?elegir=1" className="settings-menu-link" onClick={() => setOpen(false)}>
                  <IconShuffle size={15} /> Cambiar de app
                </Link>
              )}
              <button className="settings-menu-link settings-menu-danger" onClick={salir}>
                <IconLogout size={15} /> Cerrar sesión
              </button>
            </div>
          )}
        </div>
        </div>
      </div>
      <div className="topbar-appname">App Interno</div>
      {/* V31: el Operativo ve el menú solo si su rol le da secciones extra. */}
      {(!operativo || links.length > 1) && (
      <nav className="topnav" onClickCapture={onNavClickCapture}>
        {links.map((l) => {
          const fijo = SECCIONES_FIJAS.includes(l.href);
          const esAtajo = !NAV_SECTIONS.some((s) => s.href === l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              {...getItemProps(l.href)}
              className={
                "topnav-link" +
                (pathname === l.href ? " topnav-link-active" : "") +
                (!fijo ? " topnav-link-drag" : "") +
                (esAtajo ? " topnav-link-atajo" : "") +
                (sobreHref === l.href ? " topnav-link-over" : "")
              }
              title={
                esAtajo
                  ? "Acceso directo según tus permisos"
                  : !fijo
                  ? "Arrastra para reordenar"
                  : undefined
              }
            >
              {l.label}
              {/* V148 ("5. sí"): facturas de llenados con más de 7 días sin conciliar. */}
              {l.href === "/mas" && porConciliar > 0 && (
                <span className="nav-aviso" title={textoAvisoLlenados(porConciliar)} aria-label={textoAvisoLlenados(porConciliar)}>
                  +{porConciliar > 99 ? "99" : porConciliar}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      )}
    </div>
  );
}
