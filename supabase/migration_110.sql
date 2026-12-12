-- =====================================================================
-- migration_110.sql -- V122. Las categorías de los cursos (maqueta V130,
-- "excelente"). Se puede correr más de una vez. No borra nada.
--
-- est_categorias: las categorías que separan los cursos en el catálogo, en
-- los links (cursos e interesados), en el app Gus Dive y en las listas para
-- escoger un curso. Se cambian en Catálogo de cursos › Categorías (nombre,
-- orden, agregar, quitar si no tiene cursos). Cada curso dice la suya en
-- est_cursos.grupo (que ya existía desde la migration_93).
-- La primera vez se llena con las de siempre; si ya tiene algo, no la toca.
-- =====================================================================
create table if not exists public.est_categorias (
  id text primary key,
  nombre text not null,
  orden integer not null default 0,
  creado_en timestamptz not null default now()
);
alter table public.est_categorias enable row level security;

drop policy if exists "est_categorias ver" on public.est_categorias;
create policy "est_categorias ver" on public.est_categorias for select to authenticated using (public.est_puede());
drop policy if exists "est_categorias crear" on public.est_categorias;
create policy "est_categorias crear" on public.est_categorias for insert to authenticated with check (public.est_puede('est_cursos'));
drop policy if exists "est_categorias editar" on public.est_categorias;
create policy "est_categorias editar" on public.est_categorias for update to authenticated using (public.est_puede('est_cursos'));
drop policy if exists "est_categorias borrar" on public.est_categorias;
create policy "est_categorias borrar" on public.est_categorias for delete to authenticated using (public.est_puede('est_cursos'));

insert into public.est_categorias (id, nombre, orden)
select x.id, x.nombre, x.orden
from (values ('buceo', 'Cursos de buceo', 1), ('primeros_auxilios', 'Primeros auxilios', 2), ('especialidad', 'Especialidades', 3), ('otros', 'Otros', 4)) as x(id, nombre, orden)
where not exists (select 1 from public.est_categorias);
