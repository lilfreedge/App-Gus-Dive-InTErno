import { createServiceClient } from "@/lib/supabase/service";
import { infoPublica } from "@/lib/estudiantes/presupuesto";
import { filaACurso } from "@/lib/estudiantes/datos";
import { TIENDA } from "@/lib/viajes/servidor";
import { CUENTAS_CURSOS, TITULAR_CURSOS, RNC_CURSOS } from "@/lib/estudiantes/modelo";
import EstudiantePublico from "@/components/estudiantes/Publico";
import { fechasProximas } from "@/lib/estudiantes/fechas-servidor";
import { cargarCategorias } from "@/lib/estudiantes/categorias";
import { metaClientes, APP_CLIENTES } from "@/lib/metadata-clientes";

export const dynamic = "force-dynamic";
// V76 (pedido explícito: "vamos con la opcion 2" -- que este link se
// pueda "instalar" como una app aparte). El título cambió para que, al
// agregarlo a la pantalla de inicio, el nombre tenga sentido tanto para
// quien se está registrando como para quien ya está registrado y solo
// vuelve a ver "Mis documentos".
// V79 (recordatorio: "que la gente lo pueda tener en su cel"): en iPhone,
// al "Agregar a pantalla de inicio" sale con su ícono y su nombre.
// V81: se instala como "App Gus" (una sola app para los clientes, maqueta
// V82). V101: con su propia vista previa del link.
export const metadata = metaClientes("Mis Cursos · Gus Dive Center", "Regístrate en tu curso de buceo con Gus Dive Center y sube tus documentos.", APP_CLIENTES);

// Control Estudiantes -- el link de registro (público, sin cuenta). Solo se
// le manda al navegador la lista de cursos y cómo pagar.
export default async function EstudiantePage({ searchParams }) {
  const s = createServiceClient();
  const { data } = await s.from("est_cursos").select("*").eq("activo", true).order("orden").order("nombre");
  const lista = (data || []).map((r) => ({ ...filaACurso(r), grupo: r.grupo || null, info: infoPublica(r.info) || null }));
  // V55: con sus fechas próximas y cuántos cupos quedan ("64", "71. B").
  const { conFechas, porCurso } = await fechasProximas(s, lista.map((c) => c.id));
  // V65 ("286"): por grupos, con la información (la "i").
  // V122 ("debe de estar conectado tal cual el catálogo dentro del app y lo que
  // aparece en el link"): salen todos los cursos del catálogo, sin ninguno
  // escondido (antes "BLS + OXY" y "OWD + Nitrox" tenían en_link = false;
  // migration_109 los pasa a "Quitados").
  const cursos = lista.map((c) => ({ id: c.id, nombre: c.nombre, precio: c.precio, semana: c.semana, grupo: c.grupo || null, info: c.info || null, fechas: porCurso[c.id] || [] }));
  // V54: las cuentas de los cursos, no las de los buceos (nota 1-nov).
  // V66 ("313. ok", maqueta V66): el link de cada curso (?curso=<fecha>) no
  // pide escoger curso. Si esa fecha ya no está abierta, el link sigue normal.
  // V87 (16-nov, con foto: el link que la tienda mandó por correo a un
  // interesado abrió "Tus datos" en blanco): algunos correos entregan el link
  // con "&amp;" en vez de "&", y entonces la marca llega como "amp;i" y se
  // perdía. Se aceptan las dos formas.
  const param = (k) => {
    const v = searchParams?.[k] ?? searchParams?.[`amp;${k}`];
    return typeof v === "string" ? v : "";
  };
  const pedida = param("curso");
  const fijo = conFechas && pedida && cursos.some((c) => c.fechas.some((f) => f.id === pedida)) ? pedida : "";
  // V79: la marca del interesado al que se le mandó este link (?i=<id>).
  const marcaInteresado = param("i");
  // V87 (16-nov: él probó su link -- en la computadora "Tus datos" salía
  // lleno, pero en un celular salió en blanco): los datos del interesado ya
  // no dependen de un pedido aparte que hace la página al abrir (si ese
  // pedido fallaba o tardaba, el formulario salía vacío). Ahora vienen
  // puestos desde el servidor con la página misma.
  let preInicial = null;
  if (/^[0-9a-f-]{20,40}$/i.test(marcaInteresado)) {
    try {
      const { data: x } = await s.from("est_interesados").select("*").eq("id", marcaInteresado).maybeSingle();
      if (x) preInicial = { nombre: x.nombre || "", cel: x.celular || "", correo: x.correo || "", curso: x.curso || "" };
    } catch {}
  }
  // V81: desde App Gus ("Ver mis documentos"), entra directo a Mis documentos.
  const mis = searchParams?.mis === "1";
  // V122 (maqueta V130): las categorías del Catálogo.
  const categorias = await cargarCategorias(s);
  return <EstudiantePublico cursos={cursos} categorias={categorias} conFechas={conFechas} fijo={fijo} noAbierto={!!pedida && !fijo} marcaInteresado={marcaInteresado} preInicial={preInicial} mis={mis} tienda={{ whatsapp: TIENDA.whatsapp, titular: TITULAR_CURSOS || TIENDA.titular, rnc: RNC_CURSOS, cuentas: CUENTAS_CURSOS }} />;
}
