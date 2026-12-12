import { agruparCursos } from "@/lib/estudiantes/categorias";

// V122 (maqueta V130, "6"): las opciones de una lista para escoger un curso,
// con el título de cada categoría (los títulos no se pueden escoger).
// `porNombre`: el valor de cada opción es el nombre del curso (si no, el id).
export default function OpcionesCursos({ cursos, categorias, porNombre = false }) {
  return agruparCursos(cursos, categorias).map((g) => (
    <optgroup key={g.id} label={g.nombre}>
      {g.lista.map((c) => (
        <option key={c.id || c.nombre} value={porNombre ? c.nombre : c.id}>
          {c.nombre}
        </option>
      ))}
    </optgroup>
  ));
}
