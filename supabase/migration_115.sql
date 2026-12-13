-- V124 (maquetas V157/V158, "8. ok"): cerrar un curso cuando ya está todo listo
-- (todos procesados, pago al instructor y presupuesto entregado). Los cerrados
-- salen de "Cursos abiertos" y quedan en Más › Historial de cursos (se pueden
-- reabrir). Se puede correr más de una vez y no borra nada.
alter table public.est_fechas add column if not exists cerrado_en timestamptz;
alter table public.est_fechas add column if not exists cerrado_por text;
