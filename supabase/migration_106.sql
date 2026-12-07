-- V119 (maqueta V123, "294. bien"): el link del grupo de WhatsApp de cada
-- curso abierto (cada fecha). Opcional. Se puede correr más de una vez y no
-- borra nada. Mientras no se corra, el app funciona igual pero no guarda el link.
alter table public.est_fechas add column if not exists link_grupo text;
