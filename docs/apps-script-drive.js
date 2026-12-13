// =====================================================================
// Gus Dive · Copia de los estudiantes en el Drive (V121)
//
// Este código va en script.google.com, entrando con el Gmail de la tienda
// (el que crea hoy las carpetas de los estudiantes). Recibe del app los
// documentos de cada estudiante y los guarda en la carpeta "Estudiantes",
// en una carpeta por estudiante: "NOMBRE (AAAA-MM-DD)".
//
// - Si la carpeta del estudiante ya existe (aunque esté escrita un poco
//   distinto: sin paréntesis, con doble espacio, 1990-6-30), usa esa.
// - Si un archivo con el mismo nombre ya está (porque el estudiante cambió
//   su foto, por ejemplo), el viejo NO se borra: se le cambia el nombre a
//   "foto (antes 2026-12-08).jpg".
// - Solo acepta lo que llegue con la CLAVE (la misma que se pone en Vercel).
//
// Los pasos para ponerlo están en el chat (y en el doc del proyecto).
// La CLAVE la inventa sola la función "probar" la primera vez (V124).
// =====================================================================

// La carpeta "Estudiantes" (sale en el link de la carpeta, después de /folders/).
const CARPETA_ESTUDIANTES = "1YZQ23sPQeu6s-ZBqwumv-cm79eWzIsCz";

function doPost(e) {
  const salida = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (x) {
    return salida({ error: "No llegó bien." });
  }
  const clave = PropertiesService.getScriptProperties().getProperty("CLAVE");
  if (!clave || d.clave !== clave) return salida({ error: "clave" });
  if (!d.carpeta || !Array.isArray(d.archivos)) return salida({ error: "Faltan datos." });

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const carpeta = carpetaDe(d.carpeta);
    const hoy = Utilities.formatDate(new Date(), "America/Santo_Domingo", "yyyy-MM-dd");
    d.archivos.forEach(function (a) {
      const viejos = carpeta.getFilesByName(a.nombre);
      while (viejos.hasNext()) {
        const v = viejos.next();
        v.setName(a.nombre.replace(/(\.[^.]+)?$/, " (antes " + hoy + ")$1"));
      }
      carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(a.datos), a.mime, a.nombre));
    });
    return salida({ ok: true, url: carpeta.getUrl() });
  } catch (x) {
    return salida({ error: String(x && x.message ? x.message : x).slice(0, 200) });
  } finally {
    lock.releaseLock();
  }
}

// La carpeta del estudiante: la que ya tenga (guardada o buscada), o una nueva.
function carpetaDe(nombre) {
  const raiz = DriveApp.getFolderById(CARPETA_ESTUDIANTES);
  const props = PropertiesService.getScriptProperties();
  const k = "c:" + parecido(nombre);
  const guardada = props.getProperty(k);
  if (guardada) {
    try {
      const f = DriveApp.getFolderById(guardada);
      if (!f.isTrashed()) return f;
    } catch (x) {}
  }
  const meta = parecido(nombre);
  const todas = raiz.getFolders();
  while (todas.hasNext()) {
    const f = todas.next();
    if (parecido(f.getName()) === meta) {
      props.setProperty(k, f.getId());
      return f;
    }
  }
  const nueva = raiz.createFolder(nombre);
  props.setProperty(k, nueva.getId());
  return nueva;
}

// Para comparar nombres: sin tildes, en mayúsculas, sin signos, y los números sin ceros delante.
function parecido(t) {
  return String(t || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map(function (p) {
      return /^\d+$/.test(p) ? String(Number(p)) : p;
    })
    .join(" ");
}

// Para probar que el script tiene permiso de entrar a la carpeta (botón "Run").
// V124: la primera vez también inventa la CLAVE sola y la enseña abajo, en el
// registro de ejecución, para copiarla en Vercel (DRIVE_SCRIPT_CLAVE). Las
// siguientes veces enseña la misma.
function probar() {
  Logger.log("Carpeta: " + DriveApp.getFolderById(CARPETA_ESTUDIANTES).getName());
  const props = PropertiesService.getScriptProperties();
  let clave = props.getProperty("CLAVE");
  if (!clave) {
    clave = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "").slice(0, 8);
    props.setProperty("CLAVE", clave);
  }
  Logger.log("Clave para Vercel (DRIVE_SCRIPT_CLAVE): " + clave);
}
