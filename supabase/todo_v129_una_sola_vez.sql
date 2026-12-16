-- Todo lo de la V129 en un solo archivo (migration_119). Se puede correr más de una vez.

-- ---------------------------------------------------------------- migration_119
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
