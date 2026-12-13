-- Todo lo de la V123 en un solo archivo (migration_113 y migration_114). Se puede correr más de una vez.

-- ---------------------------------------------------------------- migration_113
-- V123 (maqueta V148, "11. a"): "Qué leer para la primera clase" del correo del
-- manual. Se guarda en est_cursos.info (campo "leer"); no hace falta columna
-- nueva. Esto solo lo deja lleno en Open Water Diver, si todavía está vacío.
-- Se puede correr más de una vez y no borra nada.
update public.est_cursos
set info = coalesce(info, '{}'::jsonb) || jsonb_build_object('leer', 'los capítulos 1 y 2')
where lower(trim(nombre)) = 'open water diver'
  and coalesce(info->>'leer', '') = '';

-- ---------------------------------------------------------------- migration_114
-- V123 (maqueta V150, "15. 3" y "si y pon un fácil acceso a ver la cédula"):
-- el lugar de nacimiento para el récord de SNSI. El app lo lee de la cédula
-- que subió la persona y la tienda lo confirma o lo corrige en la ficha.
--   lugar_nacimiento: lo confirmado (solo esto sale en el récord de SNSI).
--   lugar_lectura:    lo que leyó el app { texto, en, de (qué archivo),
--                     motivo si no se pudo, confirmadoPor, confirmadoEn }.
-- Se puede correr más de una vez y no borra nada.
alter table public.viajes_buzos add column if not exists lugar_nacimiento text;
alter table public.viajes_buzos add column if not exists lugar_lectura jsonb;
