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
