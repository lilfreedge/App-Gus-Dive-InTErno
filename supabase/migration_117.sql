-- V124 (maqueta V156, "4": "en info me pongas una bitácora de cada curso
-- solamente a mí"): lo que se hace en un curso (presupuesto, itinerario, cerrar,
-- cambios del curso) queda ligado a ese curso. Lo de sus estudiantes ya se
-- encuentra por el estudiante. Se puede correr más de una vez y no borra nada.
alter table public.est_bitacora add column if not exists fecha_id uuid;
create index if not exists est_bitacora_fecha_idx on public.est_bitacora (fecha_id);
