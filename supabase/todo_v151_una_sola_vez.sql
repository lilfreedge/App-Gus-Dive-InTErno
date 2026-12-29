-- todo_v151_una_sola_vez.sql -- V142 a V151 (28-dic-2026). Pegar completo en
-- Supabase › SQL Editor y darle Run. Se puede correr más de una vez y no
-- borra datos (si ya corriste el de la V145 o el de la V148, corre este igual:
-- trae lo mismo más la migration_129). Trae:
--   migration_125: quien tiene "Solo ver" puede dejar notas internas en las
--                  órdenes y quitar las suyas (nada más);
--   migration_126: Solo ver tampoco puede asignar órdenes, registrar pruebas
--                  hidrostáticas ni guardar los correos del presupuesto, ni
--                  siquiera sin la app;
--   migration_127: notas en la conciliación de Equipos de clientes, y la
--                  conciliación de llenados de App Interno (con sus notas);
--   migration_128: el aviso rojo de facturas de llenados por conciliar;
--   migration_129: Bot Gus en Conciliación (lo que encuentra y sus ajustes).

-- ===== migration_125 =====
do $$
begin
  execute 'drop policy if exists "Solo ver no crea" on public.ordenes_notas_internas';
  execute 'drop policy if exists "Solo ver no borra" on public.ordenes_notas_internas';
exception when undefined_table then
  raise notice 'Sin la tabla ordenes_notas_internas (migration_75): no hay nada que cambiar.';
end $$;

-- ===== migration_126 =====
-- migration_126.sql -- V142 (28-dic-2026). "Solo ver" de verdad también en
-- las funciones de la base (pregunta del 22-dic, contestada el 28-dic: "sí,
-- ciérralo"). Quien tiene Solo ver no ve los botones, pero estas 3 funciones
-- se podían llamar sin la app. Ahora dicen que no:
--   asignar_orden                     (asignar una orden a un técnico)
--   registrar_prueba_hidrostatica     (registrar una prueba; inactivar un
--                                      tanque rechazado pasa solo dentro de
--                                      esta, así que también queda cerrado)
--   est_guardar_correos_presupuesto   (correos del presupuesto de estudiantes)
-- Poner las piezas de un mantenimiento (aplicar_componentes_mantenimiento) ya
-- estaba cerrado: solo pasa al guardar un mantenimiento, y eso Solo ver ya no
-- puede (migration_119).
-- Cada función es la misma de antes, con el candado al principio. Para todos
-- los demás no cambia nada. Se puede correr más de una vez y no borra datos.

-- es_solo_ver (la misma de la migration_119, por si acaso)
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

-- asignar_orden (copia de migration_66.sql, con el candado de Solo ver al principio)
create or replace function public.asignar_orden(p_orden uuid, p_tecnico uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_orden public.ordenes_equipos;
  v_yo text;
  v_antes text;
  v_nuevo text;
  v_entrada jsonb;
begin
  -- V142: quien tiene Solo ver no puede hacer esto, ni siquiera sin la app.
  if public.es_solo_ver() then
    raise exception 'Tienes acceso de solo ver: no puedes hacer cambios.';
  end if;
  if auth.uid() is null or not (public.is_titular() or public.tiene_permiso('equipos_clientes_asignar')) then
    raise exception 'No tienes permiso para asignar órdenes.';
  end if;

  select * into v_orden from public.ordenes_equipos where id = p_orden;
  if v_orden.id is null then
    raise exception 'Esa orden ya no existe. Vuelve a abrir la pantalla.';
  end if;
  if v_orden.estado = 'Entregado' then
    raise exception 'Esta orden ya se entregó: no se puede asignar.';
  end if;
  if v_orden.tecnico_asignado_id is not distinct from p_tecnico then
    return;
  end if;

  if p_tecnico is not null then
    select full_name into v_nuevo from public.profiles where id = p_tecnico and eliminado_en is null;
    if not found then
      raise exception 'Esa persona ya no está disponible. Vuelve a abrir la pantalla.';
    end if;
  end if;

  select full_name into v_yo from public.profiles where id = auth.uid();
  select full_name into v_antes from public.profiles where id = v_orden.tecnico_asignado_id;

  v_entrada := jsonb_build_object(
    'fecha', to_char(now() at time zone 'America/Santo_Domingo', 'YYYY-MM-DD'),
    'tipo', 'asignacion',
    'texto', case
               when p_tecnico is null then 'Se quitó la asignación'
               when v_orden.tecnico_asignado_id is null then 'Asignada a ' || coalesce(v_nuevo, '—')
               else 'Reasignada a ' || coalesce(v_nuevo, '—')
             end,
    'usuario', v_yo
  );
  if v_orden.tecnico_asignado_id is not null then
    v_entrada := v_entrada || jsonb_build_object(
      'detalle', case when p_tecnico is null then 'Estaba asignada a ' else 'Antes: ' end || coalesce(v_antes, '—')
    );
  end if;

  update public.ordenes_equipos
     set tecnico_asignado_id = p_tecnico,
         asignada_en = case when p_tecnico is null then null else now() end,
         asignada_por = case when p_tecnico is null then null else auth.uid() end,
         bitacora_orden = jsonb_build_array(v_entrada) || coalesce(bitacora_orden, '[]'::jsonb)
   where id = p_orden;
end;
$$;
grant execute on function public.asignar_orden(uuid, uuid) to authenticated;

-- registrar_prueba_hidrostatica (copia de migration_63.sql, con el candado de Solo ver al principio)
create or replace function public.registrar_prueba_hidrostatica(
  p_tanque_id uuid,
  p_fecha_prueba date,
  p_resultado text,
  p_nota text default null,
  p_envio_id uuid default null,
  p_fecha_regreso date default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nombre text;
  v_codigo text;
  v_prueba uuid;
  v_envio public.envios_hidrostatica;
begin
  -- V142: quien tiene Solo ver no puede hacer esto, ni siquiera sin la app.
  if public.es_solo_ver() then
    raise exception 'Tienes acceso de solo ver: no puedes hacer cambios.';
  end if;
  if auth.uid() is null or not public.puede_registrar_hidrostatica() then
    raise exception 'No tienes permiso para registrar pruebas hidrostáticas.';
  end if;
  if p_resultado not in ('Aprobado', 'Rechazado') then
    raise exception 'Resultado no válido.';
  end if;

  select full_name into v_nombre from public.profiles where id = auth.uid();
  select codigo into v_codigo from public.tanques_alquiler where id = p_tanque_id;
  if v_codigo is null then
    raise exception 'No se encontró el tanque.';
  end if;

  if p_envio_id is not null then
    select * into v_envio from public.envios_hidrostatica where id = p_envio_id for update;
    if v_envio.id is null then
      raise exception 'No se encontró el envío.';
    end if;
    if v_envio.fecha_regreso is not null then
      raise exception 'Ese tanque ya tiene registrado su regreso.';
    end if;
    if p_fecha_regreso is null or p_fecha_regreso < v_envio.fecha_envio then
      raise exception 'La fecha de regreso no puede ser antes del envío.';
    end if;
  end if;

  insert into public.pruebas_hidrostaticas
    (user_id, nombre_usuario_snapshot, tanque_id, tanque_codigo_snapshot, fecha_prueba, resultado, nota)
  values
    (auth.uid(), v_nombre, p_tanque_id, v_codigo, date_trunc('month', p_fecha_prueba)::date, p_resultado, nullif(trim(p_nota), ''))
  returning id into v_prueba;

  if p_envio_id is not null then
    update public.envios_hidrostatica
      set fecha_regreso = p_fecha_regreso, prueba_id = v_prueba, user_regreso_id = auth.uid()
      where id = p_envio_id;
  end if;

  if p_resultado = 'Aprobado' then
    insert into public.inspecciones_visuales
      (user_id, nombre_usuario_snapshot, tanque_id, tanque_codigo_snapshot, resultado, nota, fecha_inspeccion)
    values
      (auth.uid(), v_nombre, p_tanque_id, v_codigo, 'Aprobado', 'Hecha junto con la prueba hidrostática.',
       coalesce(p_fecha_regreso, date_trunc('month', p_fecha_prueba)::date));
  end if;

  return v_prueba;
end;
$$;
grant execute on function public.registrar_prueba_hidrostatica(uuid, date, text, text, uuid, date) to authenticated;

-- est_guardar_correos_presupuesto (copia de migration_118.sql, con el candado de Solo ver al principio)
create or replace function public.est_guardar_correos_presupuesto(lista text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- V142: quien tiene Solo ver no puede hacer esto, ni siquiera sin la app.
  if public.es_solo_ver() then
    raise exception 'Tienes acceso de solo ver: no puedes hacer cambios.';
  end if;
  if not (
    public.is_titular()
    or exists (
      select 1 from public.profiles pf
      where pf.id = auth.uid()
        and pf.eliminado_en is null
        and (pf.is_admin or (coalesce(pf.permisos->>'acceso_estudiantes', 'false') = 'true' and coalesce(pf.permisos->>'est_correos', 'false') = 'true'))
    )
  ) then
    raise exception 'No autorizado';
  end if;
  update public.app_config set presupuesto_correos = coalesce(lista, '{}') where id = true;
end;
$$;
grant execute on function public.est_guardar_correos_presupuesto(text[]) to authenticated;

-- ===== migration_127 =====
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

-- ===== migration_128 =====
-- migration_128.sql -- V148 (28-dic-2026, "5. sí"): el aviso rojo de
-- conciliación también en App Interno. Cuenta las facturas de llenados que
-- faltan por conciliar y cuyo último llenado tiene más de p_dias días (7).
-- Solo cuenta para el Titular o quien tenga el permiso de Conciliación de
-- App Interno; para los demás da 0. Se puede correr más de una vez y no
-- borra datos. Necesita la migration_127 (tabla llenados_conciliacion).

create or replace function public.contar_facturas_llenados_por_conciliar(p_dias integer default 7)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not (public.is_titular() or public.tiene_permiso('conciliacion_llenados')) then 0
    else (
      select count(*)::int
      from (
        select upper(trim(factura_no)) as f, max(created_at) as ultimo
        from public.llenados_tanques
        where facturado and coalesce(trim(factura_no), '') <> ''
        group by 1
      ) x
      where x.ultimo < now() - make_interval(days => greatest(coalesce(p_dias, 7), 0))
        and not exists (
          select 1 from public.llenados_conciliacion c
          where c.factura = x.f and c.conciliada_en is not null
        )
    )
  end;
$$;

revoke all on function public.contar_facturas_llenados_por_conciliar(integer) from public;
grant execute on function public.contar_facturas_llenados_por_conciliar(integer) to authenticated;

-- ===== migration_129 =====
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
