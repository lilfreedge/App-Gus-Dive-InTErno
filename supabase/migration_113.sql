-- V123 (maqueta V148, "11. a"): "Qué leer para la primera clase" del correo del
-- manual. Se guarda en est_cursos.info (campo "leer"); no hace falta columna
-- nueva. Esto solo lo deja lleno en Open Water Diver, si todavía está vacío.
-- Se puede correr más de una vez y no borra nada.
update public.est_cursos
set info = coalesce(info, '{}'::jsonb) || jsonb_build_object('leer', 'los capítulos 1 y 2')
where lower(trim(nombre)) = 'open water diver'
  and coalesce(info->>'leer', '') = '';
