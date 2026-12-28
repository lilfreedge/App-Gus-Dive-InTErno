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
