-- V134: Inventario ADMcloud (maquetas V173, V174 y V175: conteo físico,
-- "B, aparte abajo en Herramientas", logos de Gus y ADM Cloud). Se sube el
-- Excel de ADM Cloud (Reportes › Inventario › Existencia por ubicación,
-- Ubicación: Tienda) y se cuenta desde el celular.
-- Quién entra: el Titular y quien tenga "Inventario ADMcloud" en Accesos a
-- apps (permisos.acceso_inventario). Cerrar o borrar un conteo: el Titular y
-- los administradores. Se puede correr más de una vez y no borra nada.

create or replace function public.inv_puede()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select p.es_titular
        or p.is_admin
        or coalesce((p.permisos->>'acceso_inventario')::boolean, false)
      from public.profiles p
     where p.id = auth.uid()
  ), false)
$$;
grant execute on function public.inv_puede() to authenticated;

create or replace function public.inv_jefe()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.es_titular or p.is_admin from public.profiles p where p.id = auth.uid()), false)
$$;
grant execute on function public.inv_jefe() to authenticated;

-- Un conteo (un Excel subido).
create table if not exists public.inv_conteos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  ubicacion text,
  archivo text,
  estado text not null default 'abierto' check (estado in ('abierto', 'cerrado')),
  total_items integer not null default 0,
  creado_por uuid default auth.uid(),
  creado_por_nombre text,
  creado_en timestamptz not null default now(),
  cerrado_por uuid,
  cerrado_por_nombre text,
  cerrado_en timestamptz
);
-- Un solo conteo abierto a la vez.
create unique index if not exists inv_conteos_uno_abierto on public.inv_conteos ((true)) where estado = 'abierto';

-- Los artículos de ese conteo (lo que dice ADM y lo que se contó).
create table if not exists public.inv_items (
  id uuid primary key default gen_random_uuid(),
  conteo_id uuid not null references public.inv_conteos(id) on delete cascade,
  codigo text not null,
  descripcion text,
  linea text,
  marca text,
  unidad text,
  existencia numeric not null default 0,
  costo numeric,
  agregado boolean not null default false,   -- no estaba en el Excel de ADM
  contado numeric,
  contado_por uuid,
  contado_por_nombre text,
  contado_en timestamptz,
  unique (conteo_id, codigo)
);
create index if not exists inv_items_conteo on public.inv_items (conteo_id);

-- Cuándo y quién contó lo pone la base (así todos los celulares se ponen al
-- día con la misma hora, la del servidor).
create or replace function public.inv_items_tocar()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.contado is not null then
      new.contado_en := now();
      new.contado_por := auth.uid();
    end if;
  elsif new.contado is distinct from old.contado then
    new.contado_en := now();
    new.contado_por := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists inv_items_tocar on public.inv_items;
create trigger inv_items_tocar before insert or update on public.inv_items
  for each row execute function public.inv_items_tocar();

alter table public.inv_conteos enable row level security;
alter table public.inv_items enable row level security;

drop policy if exists "inv_conteos ver" on public.inv_conteos;
create policy "inv_conteos ver" on public.inv_conteos for select to authenticated using (public.inv_puede());
drop policy if exists "inv_conteos crear" on public.inv_conteos;
create policy "inv_conteos crear" on public.inv_conteos for insert to authenticated with check (public.inv_puede() and estado = 'abierto');
-- Cerrarlo solo el Titular o un administrador.
drop policy if exists "inv_conteos cambiar" on public.inv_conteos;
create policy "inv_conteos cambiar" on public.inv_conteos for update to authenticated
  using (public.inv_puede())
  with check (public.inv_puede() and (estado = 'abierto' or public.inv_jefe()));
drop policy if exists "inv_conteos borrar" on public.inv_conteos;
create policy "inv_conteos borrar" on public.inv_conteos for delete to authenticated using (public.inv_jefe());

drop policy if exists "inv_items ver" on public.inv_items;
create policy "inv_items ver" on public.inv_items for select to authenticated using (public.inv_puede());
-- Contar o agregar solo mientras el conteo está abierto.
drop policy if exists "inv_items crear" on public.inv_items;
create policy "inv_items crear" on public.inv_items for insert to authenticated
  with check (public.inv_puede() and exists (select 1 from public.inv_conteos c where c.id = conteo_id and c.estado = 'abierto'));
drop policy if exists "inv_items contar" on public.inv_items;
create policy "inv_items contar" on public.inv_items for update to authenticated
  using (public.inv_puede() and exists (select 1 from public.inv_conteos c where c.id = conteo_id and c.estado = 'abierto'));
drop policy if exists "inv_items borrar" on public.inv_items;
create policy "inv_items borrar" on public.inv_items for delete to authenticated using (public.inv_jefe());

-- "Solo ver" (V129, migration_119): tampoco cuenta ni abre conteos.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'es_solo_ver') then
    execute 'drop policy if exists "Solo ver no crea" on public.inv_conteos';
    execute 'create policy "Solo ver no crea" on public.inv_conteos as restrictive for insert to authenticated with check (not public.es_solo_ver())';
    execute 'drop policy if exists "Solo ver no cambia" on public.inv_conteos';
    execute 'create policy "Solo ver no cambia" on public.inv_conteos as restrictive for update to authenticated using (not public.es_solo_ver())';
    execute 'drop policy if exists "Solo ver no borra" on public.inv_conteos';
    execute 'create policy "Solo ver no borra" on public.inv_conteos as restrictive for delete to authenticated using (not public.es_solo_ver())';
    execute 'drop policy if exists "Solo ver no crea" on public.inv_items';
    execute 'create policy "Solo ver no crea" on public.inv_items as restrictive for insert to authenticated with check (not public.es_solo_ver())';
    execute 'drop policy if exists "Solo ver no cambia" on public.inv_items';
    execute 'create policy "Solo ver no cambia" on public.inv_items as restrictive for update to authenticated using (not public.es_solo_ver())';
    execute 'drop policy if exists "Solo ver no borra" on public.inv_items';
    execute 'create policy "Solo ver no borra" on public.inv_items as restrictive for delete to authenticated using (not public.es_solo_ver())';
  end if;
end $$;
