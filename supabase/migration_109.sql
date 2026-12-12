-- =====================================================================
-- migration_109.sql -- V122. El catálogo y los links, iguales.
-- Se puede correr más de una vez. No borra nada.
--
-- "Debe de estar conectado tal cual el catálogo dentro del app y lo que
-- aparece en el link" → "ok". Desde la V65 (migration_93), "BLS + OXY" y
-- "OWD + Nitrox" seguían en el catálogo pero escondidos de los links
-- (en_link = false). Ahora:
--   1) Los que estaban escondidos pasan a "Quitados" (activo = false). En
--      Catálogo de cursos salen abajo, con "volver a ponerlo".
--   2) Ya ningún curso queda escondido: el app ya no usa en_link (la
--      columna se queda, sin uso).
-- =====================================================================
update public.est_cursos set activo = false where en_link = false and activo = true;
update public.est_cursos set en_link = true where en_link = false;
