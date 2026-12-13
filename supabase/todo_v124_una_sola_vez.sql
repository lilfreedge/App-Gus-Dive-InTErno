-- Todo lo de la V124 en un solo archivo (migration_115, migration_116, migration_117 y migration_118). Se puede correr más de una vez.

-- ---------------------------------------------------------------- migration_115
-- V124 (maquetas V157/V158, "8. ok"): cerrar un curso cuando ya está todo listo
-- (todos procesados, pago al instructor y presupuesto entregado). Los cerrados
-- salen de "Cursos abiertos" y quedan en Más › Historial de cursos (se pueden
-- reabrir). Se puede correr más de una vez y no borra nada.
alter table public.est_fechas add column if not exists cerrado_en timestamptz;
alter table public.est_fechas add column if not exists cerrado_por text;

-- ---------------------------------------------------------------- migration_116
-- V124 (maqueta V159, "2. manera a"): los nombres de las líneas de los
-- presupuestos predeterminados (Más › Catálogo de cursos › el curso ›
-- Presupuestos), en todas las hojas de todos los cursos de una vez:
--   "Cargadores"         -> "Cargadores de instructor/divemaster"
--   "Parqueo"            -> "Parqueo de instructor/divemaster"
--   "Persona extra Yola" -> "Buzo extra en Yola"
-- Solo cambia líneas que se llamen exactamente así. Los presupuestos que ya se
-- pidieron en cada curso se quedan como se enviaron. Se puede correr más de una
-- vez y no borra nada.
update public.est_cursos
set info = jsonb_set(
  info,
  '{presupuestos}',
  replace(replace(replace((info->'presupuestos')::text,
    '"t": "Cargadores"', '"t": "Cargadores de instructor/divemaster"'),
    '"t": "Parqueo"', '"t": "Parqueo de instructor/divemaster"'),
    '"t": "Persona extra Yola"', '"t": "Buzo extra en Yola"')::jsonb
)
where info ? 'presupuestos'
  and (info->'presupuestos')::text ~ '"t": "(Cargadores|Parqueo|Persona extra Yola)"';

-- ---------------------------------------------------------------- migration_117
-- V124 (maqueta V156, "4": "en info me pongas una bitácora de cada curso
-- solamente a mí"): lo que se hace en un curso (presupuesto, itinerario, cerrar,
-- cambios del curso) queda ligado a ese curso. Lo de sus estudiantes ya se
-- encuentra por el estudiante. Se puede correr más de una vez y no borra nada.
alter table public.est_bitacora add column if not exists fecha_id uuid;
create index if not exists est_bitacora_fecha_idx on public.est_bitacora (fecha_id);

-- ---------------------------------------------------------------- migration_118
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
