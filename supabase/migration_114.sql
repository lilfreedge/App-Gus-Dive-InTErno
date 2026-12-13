-- V123 (maqueta V150, "15. 3" y "si y pon un fácil acceso a ver la cédula"):
-- el lugar de nacimiento para el récord de SNSI. El app lo lee de la cédula
-- que subió la persona y la tienda lo confirma o lo corrige en la ficha.
--   lugar_nacimiento: lo confirmado (solo esto sale en el récord de SNSI).
--   lugar_lectura:    lo que leyó el app { texto, en, de (qué archivo),
--                     motivo si no se pudo, confirmadoPor, confirmadoEn }.
-- Se puede correr más de una vez y no borra nada.
alter table public.viajes_buzos add column if not exists lugar_nacimiento text;
alter table public.viajes_buzos add column if not exists lugar_lectura jsonb;
