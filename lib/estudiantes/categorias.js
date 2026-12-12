// V122 (maqueta V130, "excelente"): las categorías de los cursos (Cursos de
// buceo, Primeros auxilios, Especialidades…). Se manejan en Catálogo de
// cursos › Categorías (nombre y orden; migration_110, tabla est_categorias)
// y cada curso dice la suya en est_cursos.grupo (el id de la categoría).
// Salen en el catálogo, en los links (cursos e interesados), en el app Gus
// Dive y en las listas para escoger un curso dentro del app.
// Sin el SQL (o si la tabla está vacía), las de siempre (las del link de
// cursos desde la V65).
export const CATEGORIAS_BASE = [
  { id: "buceo", nombre: "Cursos de buceo", orden: 1 },
  { id: "primeros_auxilios", nombre: "Primeros auxilios", orden: 2 },
  { id: "especialidad", nombre: "Especialidades", orden: 3 },
  { id: "otros", nombre: "Otros", orden: 4 },
];

export const filaACategoria = (r) => ({ id: String(r.id || ""), nombre: String(r.nombre || "").trim(), orden: Number(r.orden) || 0 });

export function listaCategorias(filas) {
  const l = (filas || []).map(filaACategoria).filter((c) => c.id && c.nombre);
  return l.length ? l.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)) : CATEGORIAS_BASE;
}

// La categoría de un curso. Un curso sin categoría (o con una que ya no
// existe) va en "Cursos de buceo", como en el link de cursos hasta ahora; si
// esa tampoco existe, en la primera.
export function categoriaDe(curso, cats) {
  const g = String(curso?.grupo || "");
  return cats.find((c) => c.id === g) || cats.find((c) => c.id === "buceo") || cats[0] || null;
}

// Los cursos por categoría, en el orden de las categorías (las vacías no salen).
export function agruparCursos(cursos, cats) {
  const lista = cats?.length ? cats : CATEGORIAS_BASE;
  const grupos = lista.map((c) => ({ ...c, lista: [] }));
  for (const x of cursos || []) {
    const c = categoriaDe(x, lista);
    (grupos.find((g) => g.id === c?.id) || grupos[0]).lista.push(x);
  }
  return grupos.filter((g) => g.lista.length);
}

// En el servidor (links y app Gus Dive), con el cliente de Supabase que se le pase.
export async function cargarCategorias(s) {
  const { data, error } = await s.from("est_categorias").select("*").order("orden");
  return listaCategorias(error ? [] : data);
}
