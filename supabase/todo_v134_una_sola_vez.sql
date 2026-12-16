-- =====================================================================
-- todo_v134_una_sola_vez.sql -- TODO el SQL que falta, en un solo archivo.
-- Pégalo completo en Supabase › SQL Editor y dale Run una vez.
-- Trae: migration_119 (V129, Solo ver de verdad), migration_120 (V131, avisos
-- de cambio de estado), migration_121 (V133, tanques) y migration_122 (V134,
-- Inventario ADMcloud). Si ya corriste todo_v133, igual puedes correr este:
-- se puede correr más de una vez y no borra nada.
-- =====================================================================

-- ============ migration_119.sql ============
-- V129 ("confírmame full que ese acceso de solo ver es exclusivamente para
-- ver, que no permita hacer nada" → "ok"): "Solo ver" de verdad, en todas las
-- apps. Quien tenga Solo ver (y no sea Titular ni Administrador) no puede
-- crear, cambiar ni borrar nada en ninguna tabla del app ni subir archivos,
-- aunque se haya quedado algún botón a la vista. Solo puede lo suyo: su perfil,
-- marcar avisos y notas como leídos y los avisos en el celular.
-- Son reglas que se suman a las de siempre ("restrictive"): a los demás no les
-- cambia nada. Se puede correr más de una vez y no borra nada.

create or replace function public.es_solo_ver()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select coalesce(p.permisos->>'solo_ver', 'false') = 'true'
       and not coalesce(p.es_titular, false)
       and not coalesce(p.is_admin, false)
    from public.profiles p
    where p.id = auth.uid()
  ), false);
$$;

grant execute on function public.es_solo_ver() to authenticated, anon;

do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relrowsecurity
      and c.relname not in (
        'profiles', 'notificaciones', 'ordenes_notas_leidas', 'avisos_fijos_leidos',
        'viajes_push', 'viajes_notificaciones', 'gus_push', 'gus_uso', 'gus_codigos', 'gus_avisos', 'migraciones_hechas'
      )
  loop
    execute format('drop policy if exists "Solo ver no crea" on public.%I', t.relname);
    execute format('create policy "Solo ver no crea" on public.%I as restrictive for insert to authenticated with check (not public.es_solo_ver())', t.relname);
    execute format('drop policy if exists "Solo ver no cambia" on public.%I', t.relname);
    execute format('create policy "Solo ver no cambia" on public.%I as restrictive for update to authenticated using (not public.es_solo_ver()) with check (not public.es_solo_ver())', t.relname);
    execute format('drop policy if exists "Solo ver no borra" on public.%I', t.relname);
    execute format('create policy "Solo ver no borra" on public.%I as restrictive for delete to authenticated using (not public.es_solo_ver())', t.relname);
  end loop;
end $$;

-- Archivos (fotos, cédulas, comprobantes, manuales…): tampoco sube, cambia ni borra.
do $$
begin
  execute 'drop policy if exists "Solo ver no sube" on storage.objects';
  execute 'create policy "Solo ver no sube" on storage.objects as restrictive for insert to authenticated with check (not public.es_solo_ver())';
  execute 'drop policy if exists "Solo ver no cambia archivos" on storage.objects';
  execute 'create policy "Solo ver no cambia archivos" on storage.objects as restrictive for update to authenticated using (not public.es_solo_ver())';
  execute 'drop policy if exists "Solo ver no borra archivos" on storage.objects';
  execute 'create policy "Solo ver no borra archivos" on storage.objects as restrictive for delete to authenticated using (not public.es_solo_ver())';
exception when undefined_table or invalid_schema_name then
  raise notice 'Sin storage.objects: se salta la parte de archivos.';
end $$;

-- ============ migration_120.sql ============
-- V131 (maquetas V166–V169: "que aparezca arriba una notificación temporal,
-- que cuando le dan a leído se quita, y que también figure en la campanita";
-- cambios d, e, f, g, h, i; "3. sí" a la respuesta del Hold en la campanita).
-- Cuando una orden de App Equipos de clientes cambia de estado, a los demás
-- les llega una notificación (la campanita y el aviso de arriba la leen de
-- aquí). A quien hizo el cambio no le llega. Se puede correr más de una vez y
-- no borra nada.

-- De qué es cada notificación ("estado" sale también arriba; "hold" solo en la campanita).
alter table public.notificaciones add column if not exists tipo text;

create or replace function public.avisar_estado_orden()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  yo uuid := auth.uid();
  quien text;
  num text;
  linea text;
  accion text;
  tipo text := 'estado';
  requiere boolean;
begin
  begin
    if NEW.fecha_entrega_cliente is not null and OLD.fecha_entrega_cliente is null then
      accion := 'entregó la orden %s al cliente';
    elsif NEW.verificado_por is not null and OLD.verificado_por is null and NEW.fecha_listo_entrega is not null then
      accion := 'verificó la orden %s: lista para entregar';
    elsif NEW.fecha_listo_entrega is not null and OLD.fecha_listo_entrega is null then
      select coalesce(a.verificacion_requerida->>NEW.tipo_equipo, 'true') <> 'false' into requiere
        from public.ajustes_app_clientes a where a.id = true;
      if coalesce(requiere, true) and NEW.verificado_por is null then
        accion := 'dejó lista la orden %s; falta verificarla';
      else
        accion := 'dejó lista la orden %s para entregar';
      end if;
    elsif NEW.fecha_retorno_tienda is not null and OLD.fecha_retorno_tienda is null then
      accion := 'marcó que la orden %s regresó a la tienda';
    elsif NEW.fecha_envio_hidrostatica is not null and OLD.fecha_envio_hidrostatica is null then
      accion := 'envió la orden %s a prueba hidrostática';
    elsif NEW.fecha_envio is not null and OLD.fecha_envio is null and not coalesce(NEW.reparacion_en_tienda, false) then
      accion := 'envió la orden %s a reparación';
    elsif exists (select 1 from jsonb_array_elements(case when jsonb_typeof(OLD.holds) = 'array' then OLD.holds else '[]'::jsonb end) h where coalesce((h->>'activo')::boolean, false))
      and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(NEW.holds) = 'array' then NEW.holds else '[]'::jsonb end) h where coalesce((h->>'activo')::boolean, false)) then
      accion := 'registró la respuesta del Hold de la orden %s';
      tipo := 'hold';
    else
      return NEW;
    end if;

    select nullif(split_part(trim(p.full_name), ' ', 1), '') into quien from public.profiles p where p.id = yo;
    num := coalesce(NEW.no_orden_fisico::text, NEW.folio::text, '');
    linea := coalesce(NEW.cliente_nombre_snapshot, '') || ' — ' ||
      case when NEW.tipo_equipo = 'Otro' and coalesce(NEW.tipo_equipo_otro, '') <> '' then NEW.tipo_equipo_otro else coalesce(NEW.tipo_equipo, '') end;

    insert into public.notificaciones (user_id, app, titulo, texto, url, tipo)
    select p.id, 'clientes', coalesce(quien, 'Alguien') || ' ' || format(accion, num), linea, '/app-clientes/ordenes/' || NEW.id, tipo
    from public.profiles p
    where p.id is distinct from yo
      and p.eliminado_en is null
      and coalesce(p.aprobado, true)
      and (coalesce(p.es_titular, false) or coalesce(p.permisos->>'equipos_clientes', 'false') = 'true');
  exception when others then
    -- Un aviso que falla nunca frena el guardado de la orden.
    raise warning 'avisar_estado_orden: %', sqlerrm;
  end;
  return NEW;
end;
$$;

drop trigger if exists ordenes_equipos_avisar_estado on public.ordenes_equipos;
create trigger ordenes_equipos_avisar_estado
  after update on public.ordenes_equipos
  for each row execute function public.avisar_estado_orden();

-- ============ migration_121.sql ============
-- V133 (maquetas V170 y V174): tanques de alquiler con Material, Tamaño, Gas
-- y Nota (arman la descripción, "Aluminio 80cf · AIRE"), Fabricante y Fecha
-- de fabricación. Él: "63cf: no, esos pasan a 60cf".
-- Se puede correr más de una vez y no borra nada.

alter table public.tanques_alquiler add column if not exists material text;
alter table public.tanques_alquiler add column if not exists tamano text;
alter table public.tanques_alquiler add column if not exists gas text;
alter table public.tanques_alquiler add column if not exists nota text;
alter table public.tanques_alquiler add column if not exists fabricante text;
alter table public.tanques_alquiler add column if not exists fecha_fabricacion date;

-- 1) Llena Material, Tamaño, Gas y Nota leyendo la descripción de hoy. Solo
--    los tanques que todavía no tienen nada de eso (la segunda vez no toca nada).
update public.tanques_alquiler t
   set material = case
                    when t.descripcion ~* '\maluminio\M' then 'Aluminio'
                    when t.descripcion ~* '\macero\M' then 'Acero'
                  end,
       tamano = (
         select case when m[1]::int = 63 then '60cf' else m[1]::int::text || 'cf' end
           from regexp_match(t.descripcion, '(\d{2,3})\s*(?:cf|pies)', 'i') as m
       ),
       gas = case
               when t.descripcion ~* '\mnitrox\M' then 'Nitrox'
               when t.descripcion ~* '\maire\M' then 'Aire'
             end,
       nota = nullif(trim((regexp_match(t.descripcion, '\(([^)]*)\)'))[1]), '')
 where t.descripcion is not null
   and t.material is null and t.tamano is null and t.gas is null and t.nota is null;

-- 2) Vuelve a escribir la descripción con el formato de siempre SOLO si la de
--    hoy ya venía en ese formato ("Aluminio 63cf · AIRE (amarillo)"), para que
--    los de 63cf pasen a decir 60cf. Las que dicen otra cosa no se tocan: se
--    arreglan al editar el tanque.
update public.tanques_alquiler t
   set descripcion = t.material || ' ' || t.tamano || ' · ' || upper(t.gas)
                     || coalesce(' (' || nullif(t.nota, '') || ')', '')
 where t.material is not null and t.tamano is not null and t.gas is not null
   and t.descripcion ~* '^\s*(aluminio|acero)\s+\d{2,3}\s*cf\s*·\s*(aire|nitrox)\s*(\([^)]*\))?\s*$'
   and t.descripcion is distinct from (
         t.material || ' ' || t.tamano || ' · ' || upper(t.gas)
         || coalesce(' (' || nullif(t.nota, '') || ')', '')
       );

-- Para que veas cómo quedó: los tanques activos a los que les falta algo
-- (esos se completan en Editar tanque).
select
  (select count(*) from public.tanques_alquiler where activo and material is not null and tamano is not null and gas is not null) as tanques_completos,
  (select count(*) from public.tanques_alquiler where activo and (material is null or tamano is null or gas is null)) as tanques_por_completar,
  (select string_agg(codigo || ': ' || coalesce(descripcion, 'sin descripción'), ' | ' order by codigo)
     from public.tanques_alquiler where activo and (material is null or tamano is null or gas is null)) as cuales_faltan;

-- ============ migration_122.sql ============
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

