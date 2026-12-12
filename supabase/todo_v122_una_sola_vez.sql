-- =====================================================================
-- todo_v122_una_sola_vez.sql -- V122: migration_109, 110, 111 y 112 juntas.
-- Pégalo completo en Supabase › SQL Editor y dale Run ANTES de subir la V122.
-- Se puede correr más de una vez. No borra nada.
-- =====================================================================

-- =====================================================================
-- migration_109.sql -- V122. El catálogo y los links, iguales.
-- Se puede correr más de una vez. No borra nada.
--
-- "Debe de estar conectado tal cual el catálogo dentro del app y lo que
-- aparece en el link" → "ok". Desde la V65 (migration_93), "BLS + OXY" y
-- "OWD + Nitrox" seguían en el catálogo pero escondidos de los links
-- (en_link = false). Ahora:
--   1) Los que estaban escondidos pasan a "Quitados" (activo = false). En
--      Catálogo de cursos salen abajo, con "volver a ponerlo".
--   2) Ya ningún curso queda escondido: el app ya no usa en_link (la
--      columna se queda, sin uso).
-- =====================================================================
update public.est_cursos set activo = false where en_link = false and activo = true;
update public.est_cursos set en_link = true where en_link = false;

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

-- =====================================================================
-- migration_111.sql -- V122. App Equipos de clientes: quién leyó cada nota
-- interna (maqueta V139, "1. A"). Se puede correr más de una vez. No borra
-- nada.
--
-- Al abrir una orden, sus notas internas quedan leídas por esa persona. En
-- el Inicio, las órdenes con una nota que todavía no leíste salen con
-- "Nota nueva", y el que escribió la nota ve "Leída por…".
-- =====================================================================
create table if not exists public.ordenes_notas_leidas (
  nota_id uuid not null references public.ordenes_notas_internas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null default '',
  leida_en timestamptz not null default now(),
  primary key (nota_id, user_id)
);
alter table public.ordenes_notas_leidas enable row level security;
drop policy if exists "notas leidas ver" on public.ordenes_notas_leidas;
create policy "notas leidas ver" on public.ordenes_notas_leidas for select to authenticated using (true);
drop policy if exists "notas leidas marcar" on public.ordenes_notas_leidas;
create policy "notas leidas marcar" on public.ordenes_notas_leidas for insert to authenticated with check (user_id = auth.uid());

-- =====================================================================
-- migration_112.sql -- V122. El número de miembro SNSI y la firma de cada
-- instructor (maqueta V137/V138: "el número del instructor... esta info la
-- puede coger desde la info del instructor"; "cada teoría debe tener firma
-- del instructor y del estudiante"). Se puede correr más de una vez. No
-- borra nada. La firma es una imagen en el almacenamiento estudiantes-docs
-- (carpeta instructores/).
-- =====================================================================
alter table public.est_instructores add column if not exists snsi text;
alter table public.est_instructores add column if not exists firma text;
