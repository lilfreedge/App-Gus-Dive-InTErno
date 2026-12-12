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
