-- V124 (maqueta V156, "11. ok"): el permiso "Correos automáticos" de Control
-- Estudiantes. Quien lo tenga puede cambiar SOLO la lista de correos del
-- presupuesto de cursos (app_config.presupuesto_correos); el resto de la
-- configuración sigue siendo solo del Titular. Se puede correr más de una vez
-- y no borra nada.
create or replace function public.est_guardar_correos_presupuesto(lista text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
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

revoke all on function public.est_guardar_correos_presupuesto(text[]) from public, anon;
grant execute on function public.est_guardar_correos_presupuesto(text[]) to authenticated;
