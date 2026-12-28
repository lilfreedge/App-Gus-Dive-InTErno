-- migration_127.sql -- V145 (28-dic-2026, maqueta V184 "sí").
--
-- (1) Notas en la conciliación de App Equipos de clientes ("permite que uno
--     le pueda poner una nota"): cada orden guarda sus notas de conciliación
--     (quién, cuándo, qué). Cada nota también queda en la bitácora de la orden.
-- (2) Conciliación de llenados en App Interno (Más › Conciliación): cada
--     factura de llenados se concilia aparte, con sus notas ("deja poner nota
--     en las conciliaciones de App Interno también"). Permiso nuevo:
--     conciliacion_llenados (apagado para todos; el Titular siempre).
--
-- Todo se guarda por funciones que revisan el permiso y Solo ver. Se puede
-- correr más de una vez y no borra datos.

-- (1) Notas de conciliación de las órdenes -----------------------------------
alter table public.ordenes_equipos add column if not exists conciliacion_notas jsonb not null default '[]'::jsonb;

create or replace function public.nota_conciliacion_orden(p_orden uuid, p_texto text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.ordenes_equipos%rowtype;
  yo public.profiles%rowtype;
  quien text;
  t text := left(trim(coalesce(p_texto, '')), 1000);
  nota jsonb;
  hoy text := to_char(now() at time zone 'America/Santo_Domingo', 'YYYY-MM-DD');
begin
  select * into yo from public.profiles where id = auth.uid();
  if not found or not (coalesce(yo.es_titular, false) or coalesce((yo.permisos->>'equipos_clientes_conciliacion')::boolean, false)) then
    raise exception 'No tienes permiso para poner notas en la conciliación.';
  end if;
  if coalesce((yo.permisos->>'solo_ver')::boolean, false) and not coalesce(yo.es_titular, false) and not coalesce(yo.is_admin, false) then
    raise exception 'Con Solo ver no se pueden poner notas.';
  end if;
  if t = '' then
    raise exception 'Escribe la nota.';
  end if;
  quien := coalesce(nullif(trim(yo.full_name), ''), 'Alguien');

  select * into o from public.ordenes_equipos where id = p_orden for update;
  if not found then
    raise exception 'No se encontró la orden.';
  end if;

  nota := jsonb_build_object('texto', t, 'usuario', quien, 'user_id', auth.uid(), 'creado_en', now());
  update public.ordenes_equipos
     set conciliacion_notas = case when jsonb_typeof(conciliacion_notas) = 'array' then conciliacion_notas else '[]'::jsonb end || jsonb_build_array(nota),
         bitacora_orden = jsonb_build_array(jsonb_build_object('fecha', hoy, 'tipo', 'conciliacion', 'texto', 'Nota de conciliación: ' || t, 'usuario', quien))
                          || case when jsonb_typeof(bitacora_orden) = 'array' then bitacora_orden else '[]'::jsonb end
   where id = p_orden
   returning * into o;
  return o.conciliacion_notas;
end;
$$;

revoke all on function public.nota_conciliacion_orden(uuid, text) from public;
grant execute on function public.nota_conciliacion_orden(uuid, text) to authenticated;

-- (2) Conciliación de llenados (por factura) ---------------------------------
-- "factura" es el No. de factura de los llenados, en mayúsculas y sin espacios
-- a los lados (así "f-55012" y "F-55012 " son la misma factura).
create table if not exists public.llenados_conciliacion (
  factura text primary key,
  conciliada_en timestamptz,
  conciliada_por uuid references public.profiles(id) on delete set null,
  conciliada_por_nombre text,
  notas jsonb not null default '[]'::jsonb,
  actualizado_en timestamptz not null default now()
);

alter table public.llenados_conciliacion enable row level security;

drop policy if exists "conciliacion llenados ver" on public.llenados_conciliacion;
create policy "conciliacion llenados ver" on public.llenados_conciliacion
  for select to authenticated
  using (public.is_titular() or public.tiene_permiso('conciliacion_llenados'));

-- Nadie escribe directo: solo por las dos funciones de abajo.
grant select on public.llenados_conciliacion to authenticated;

create or replace function public.puede_conciliar_llenados()
returns public.profiles
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  yo public.profiles%rowtype;
begin
  select * into yo from public.profiles where id = auth.uid();
  if not found or not (coalesce(yo.es_titular, false) or coalesce((yo.permisos->>'conciliacion_llenados')::boolean, false)) then
    raise exception 'No tienes permiso para la conciliación de llenados.';
  end if;
  if coalesce((yo.permisos->>'solo_ver')::boolean, false) and not coalesce(yo.es_titular, false) and not coalesce(yo.is_admin, false) then
    raise exception 'Con Solo ver no se puede cambiar la conciliación.';
  end if;
  return yo;
end;
$$;

revoke all on function public.puede_conciliar_llenados() from public;

create or replace function public.conciliar_factura_llenados(p_factura text, p_conciliar boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  yo public.profiles%rowtype;
  quien text;
  clave text := upper(trim(coalesce(p_factura, '')));
  fila public.llenados_conciliacion%rowtype;
begin
  yo := public.puede_conciliar_llenados();
  quien := coalesce(nullif(trim(yo.full_name), ''), 'Alguien');
  if clave = '' then
    raise exception 'Falta el No. de factura.';
  end if;

  if p_conciliar then
    if not exists (select 1 from public.llenados_tanques where facturado and upper(trim(coalesce(factura_no, ''))) = clave) then
      raise exception 'No hay llenados facturados con esa factura.';
    end if;
    insert into public.llenados_conciliacion as c (factura, conciliada_en, conciliada_por, conciliada_por_nombre, actualizado_en)
    values (clave, now(), auth.uid(), quien, now())
    on conflict (factura) do update
      set conciliada_en = coalesce(c.conciliada_en, excluded.conciliada_en),
          conciliada_por = case when c.conciliada_en is null then excluded.conciliada_por else c.conciliada_por end,
          conciliada_por_nombre = case when c.conciliada_en is null then excluded.conciliada_por_nombre else c.conciliada_por_nombre end,
          actualizado_en = now()
    returning * into fila;
  else
    update public.llenados_conciliacion
       set conciliada_en = null, conciliada_por = null, conciliada_por_nombre = null, actualizado_en = now()
     where factura = clave
     returning * into fila;
  end if;
  return jsonb_build_object('ok', true, 'factura', clave, 'conciliada_en', fila.conciliada_en, 'conciliada_por_nombre', fila.conciliada_por_nombre);
end;
$$;

create or replace function public.nota_conciliacion_llenados(p_factura text, p_texto text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  yo public.profiles%rowtype;
  quien text;
  clave text := upper(trim(coalesce(p_factura, '')));
  t text := left(trim(coalesce(p_texto, '')), 1000);
  nota jsonb;
  fila public.llenados_conciliacion%rowtype;
begin
  yo := public.puede_conciliar_llenados();
  quien := coalesce(nullif(trim(yo.full_name), ''), 'Alguien');
  if clave = '' then
    raise exception 'Falta el No. de factura.';
  end if;
  if t = '' then
    raise exception 'Escribe la nota.';
  end if;
  if not exists (select 1 from public.llenados_tanques where facturado and upper(trim(coalesce(factura_no, ''))) = clave) then
    raise exception 'No hay llenados facturados con esa factura.';
  end if;
  nota := jsonb_build_object('texto', t, 'usuario', quien, 'user_id', auth.uid(), 'creado_en', now());
  insert into public.llenados_conciliacion as c (factura, notas, actualizado_en)
  values (clave, jsonb_build_array(nota), now())
  on conflict (factura) do update
    set notas = case when jsonb_typeof(c.notas) = 'array' then c.notas else '[]'::jsonb end || jsonb_build_array(nota),
        actualizado_en = now()
  returning * into fila;
  return fila.notas;
end;
$$;

revoke all on function public.conciliar_factura_llenados(text, boolean) from public;
revoke all on function public.nota_conciliacion_llenados(text, text) from public;
grant execute on function public.conciliar_factura_llenados(text, boolean) to authenticated;
grant execute on function public.nota_conciliacion_llenados(text, text) to authenticated;
