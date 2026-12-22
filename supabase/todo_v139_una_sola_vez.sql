-- =====================================================================
-- todo_v139_una_sola_vez.sql -- TODO el SQL que falta, en un solo archivo.
-- Pégalo completo en Supabase › SQL Editor y dale Run una vez.
-- Trae: migration_123 (V138, el Excel original de cada inventario) y
-- migration_124 (V139, Conciliación en App Equipos de clientes).
-- Reemplaza a todo_v138_una_sola_vez.sql. Necesita lo de la V134
-- (todo_v134_una_sola_vez.sql), que ya corriste.
-- Se puede correr más de una vez y no borra nada.
-- =====================================================================

-- ============ migration_123.sql ============
-- (1) -----------------------------------------------------------------------
alter table public.inv_conteos add column if not exists archivo_ruta text;

-- (2) -----------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('inventario', 'inventario', false, 20971520)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists "inventario archivos ver" on storage.objects;
create policy "inventario archivos ver" on storage.objects
  for select to authenticated using (bucket_id = 'inventario' and public.inv_puede());
drop policy if exists "inventario archivos subir" on storage.objects;
create policy "inventario archivos subir" on storage.objects
  for insert to authenticated with check (bucket_id = 'inventario' and public.inv_puede());
drop policy if exists "inventario archivos borrar" on storage.objects;
create policy "inventario archivos borrar" on storage.objects
  for delete to authenticated using (bucket_id = 'inventario' and public.inv_jefe());


-- ============ migration_124.sql ============
-- (1) -----------------------------------------------------------------------
alter table public.ordenes_equipos add column if not exists conciliada_en timestamptz;
alter table public.ordenes_equipos add column if not exists conciliada_por uuid references public.profiles(id) on delete set null;
alter table public.ordenes_equipos add column if not exists conciliada_por_nombre text;
create index if not exists ordenes_equipos_por_conciliar on public.ordenes_equipos (fecha_entrega_cliente) where estado = 'Entregado' and conciliada_en is null;

-- (2) -----------------------------------------------------------------------
create or replace function public.factura_valida(p_factura text, p_cotizacion text)
returns boolean
language sql
immutable
as $$
  select coalesce(trim(p_factura), '') <> ''
     and upper(trim(p_factura)) is distinct from upper(nullif(trim(coalesce(p_cotizacion, '')), ''))
     and trim(p_factura) !~* '^cot'
     and trim(p_factura) ~ '[1-9]';
$$;

-- (3) -----------------------------------------------------------------------
create or replace function public.conciliar_orden(p_orden uuid, p_conciliar boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.ordenes_equipos%rowtype;
  yo public.profiles%rowtype;
  quien text;
  entrada jsonb;
  hoy text := to_char(now() at time zone 'America/Santo_Domingo', 'YYYY-MM-DD');
begin
  select * into yo from public.profiles where id = auth.uid();
  if not found then
    raise exception 'No tienes permiso para conciliar.';
  end if;
  if not (coalesce(yo.es_titular, false) or coalesce((yo.permisos->>'equipos_clientes_conciliacion')::boolean, false)) then
    raise exception 'No tienes permiso para conciliar.';
  end if;
  if coalesce((yo.permisos->>'solo_ver')::boolean, false) and not coalesce(yo.es_titular, false) and not coalesce(yo.is_admin, false) then
    raise exception 'Con Solo ver no se puede conciliar.';
  end if;
  quien := coalesce(nullif(trim(yo.full_name), ''), 'Alguien');

  select * into o from public.ordenes_equipos where id = p_orden for update;
  if not found then
    raise exception 'No se encontró la orden.';
  end if;

  if p_conciliar then
    if o.conciliada_en is not null then
      return jsonb_build_object('ok', true, 'conciliada_en', o.conciliada_en, 'conciliada_por_nombre', o.conciliada_por_nombre);
    end if;
    if o.estado is distinct from 'Entregado' then
      raise exception 'La orden todavía no se ha entregado.';
    end if;
    if not public.factura_valida(o.factura, o.cotizacion) then
      raise exception 'Esta orden no tiene un No. de factura (solo cotización u otro número). No se puede conciliar.';
    end if;
    entrada := jsonb_build_object('fecha', hoy, 'tipo', 'conciliacion', 'texto', 'Orden conciliada · Factura ' || trim(o.factura), 'usuario', quien);
    update public.ordenes_equipos
       set conciliada_en = now(),
           conciliada_por = auth.uid(),
           conciliada_por_nombre = quien,
           bitacora_orden = jsonb_build_array(entrada) || case when jsonb_typeof(bitacora_orden) = 'array' then bitacora_orden else '[]'::jsonb end
     where id = p_orden
     returning * into o;
  else
    if o.conciliada_en is null then
      return jsonb_build_object('ok', true, 'conciliada_en', null);
    end if;
    entrada := jsonb_build_object('fecha', hoy, 'tipo', 'conciliacion', 'texto', 'Se deshizo la conciliación (estaba conciliada por ' || coalesce(o.conciliada_por_nombre, 'alguien') || ')', 'usuario', quien);
    update public.ordenes_equipos
       set conciliada_en = null,
           conciliada_por = null,
           conciliada_por_nombre = null,
           bitacora_orden = jsonb_build_array(entrada) || case when jsonb_typeof(bitacora_orden) = 'array' then bitacora_orden else '[]'::jsonb end
     where id = p_orden
     returning * into o;
  end if;
  return jsonb_build_object('ok', true, 'conciliada_en', o.conciliada_en, 'conciliada_por_nombre', o.conciliada_por_nombre);
end;
$$;

revoke all on function public.conciliar_orden(uuid, boolean) from public;
grant execute on function public.conciliar_orden(uuid, boolean) to authenticated;
grant execute on function public.factura_valida(text, text) to authenticated;
