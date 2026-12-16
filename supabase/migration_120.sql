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
