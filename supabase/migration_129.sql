-- migration_129.sql -- V151 (28-dic-2026). Bot Gus dentro del app: revisa las
-- facturas de las órdenes entregadas contra ADM Cloud (maqueta V191, "aprobado").
-- Se puede correr más de una vez y no borra datos. Trae:
--   (1) ordenes_equipos.conciliacion_bot: lo que encontró el bot en cada orden
--       (cuadra / no cuadra, qué pide la orden y qué cobra ADM).
--   (2) bot_ajustes: los ajustes del bot (revisar de noche, conciliar las que
--       cuadran). Empieza todo apagado: el bot solo marca.
--   (3) bot_resultado_orden(...): guarda el resultado, pone la nota (sin
--       repetirla) y, si se le pide, concilia a nombre de "Bot Gus". Solo la
--       puede usar el servidor del app, no una persona desde afuera.

-- (1) -----------------------------------------------------------------------
alter table public.ordenes_equipos add column if not exists conciliacion_bot jsonb;
-- (por si todavía no se ha corrido la migration_127)
alter table public.ordenes_equipos add column if not exists conciliacion_notas jsonb not null default '[]'::jsonb;

-- (2) -----------------------------------------------------------------------
create table if not exists public.bot_ajustes (
  id boolean primary key default true check (id),
  de_noche boolean not null default false,
  conciliar boolean not null default false,
  ultimo_error text,
  actualizado_en timestamptz not null default now(),
  actualizado_por text
);
insert into public.bot_ajustes (id) values (true) on conflict (id) do nothing;
alter table public.bot_ajustes enable row level security;
-- Sin reglas para las personas: solo el servidor del app la lee y la cambia
-- (el app revisa que sea el Titular).
revoke all on public.bot_ajustes from anon, authenticated;
grant select, insert, update on public.bot_ajustes to service_role;

-- (3) -----------------------------------------------------------------------
create or replace function public.bot_resultado_orden(p_orden uuid, p_factura text, p_resultado jsonb, p_nota text default null, p_conciliar boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.ordenes_equipos%rowtype;
  bot uuid;
  quien constant text := 'Bot Gus';
  t text := left(trim(coalesce(p_nota, '')), 1000);
  notas jsonb;
  bita jsonb;
  hoy text := to_char(now() at time zone 'America/Santo_Domingo', 'YYYY-MM-DD');
begin
  select * into o from public.ordenes_equipos where id = p_orden for update;
  if not found then
    return null;
  end if;
  -- Mientras el bot miraba ADM, alguien la concilió o le cambió la factura: no se toca.
  if o.conciliada_en is not null or o.estado is distinct from 'Entregado'
     or upper(trim(coalesce(o.factura, ''))) is distinct from upper(trim(coalesce(p_factura, ''))) then
    return null;
  end if;

  select id into bot from public.profiles where lower(trim(full_name)) = 'bot gus' order by created_at limit 1;
  notas := case when jsonb_typeof(o.conciliacion_notas) = 'array' then o.conciliacion_notas else '[]'::jsonb end;
  bita := case when jsonb_typeof(o.bitacora_orden) = 'array' then o.bitacora_orden else '[]'::jsonb end;

  if t <> '' and not exists (select 1 from jsonb_array_elements(notas) n where n->>'usuario' = quien and n->>'texto' = t) then
    notas := notas || jsonb_build_array(jsonb_build_object('texto', t, 'usuario', quien, 'user_id', bot, 'creado_en', now()));
    bita := jsonb_build_array(jsonb_build_object('fecha', hoy, 'tipo', 'conciliacion', 'texto', 'Nota de conciliación: ' || t, 'usuario', quien)) || bita;
  end if;

  if coalesce(p_conciliar, false) and public.factura_valida(o.factura, o.cotizacion) then
    bita := jsonb_build_array(jsonb_build_object('fecha', hoy, 'tipo', 'conciliacion', 'texto', 'Orden conciliada · Factura ' || trim(o.factura), 'usuario', quien)) || bita;
    update public.ordenes_equipos
       set conciliada_en = now(), conciliada_por = bot, conciliada_por_nombre = quien,
           conciliacion_bot = p_resultado, conciliacion_notas = notas, bitacora_orden = bita
     where id = p_orden returning * into o;
  else
    update public.ordenes_equipos
       set conciliacion_bot = p_resultado, conciliacion_notas = notas, bitacora_orden = bita
     where id = p_orden returning * into o;
  end if;

  return jsonb_build_object('conciliada_en', o.conciliada_en, 'conciliada_por_nombre', o.conciliada_por_nombre,
                            'conciliacion_notas', o.conciliacion_notas, 'conciliacion_bot', o.conciliacion_bot);
end;
$$;

revoke all on function public.bot_resultado_orden(uuid, text, jsonb, text, boolean) from public;
do $$
begin
  execute 'revoke all on function public.bot_resultado_orden(uuid, text, jsonb, text, boolean) from anon, authenticated';
  execute 'grant execute on function public.bot_resultado_orden(uuid, text, jsonb, text, boolean) to service_role';
end $$;

notify pgrst, 'reload schema';
