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
