-- V133 (maquetas V170 y V174): tanques de alquiler con Material, Tamaño, Gas
-- y Nota (arman la descripción, "Aluminio 80cf · AIRE"), Fabricante y Fecha
-- de fabricación. Él: "63cf: no, esos pasan a 60cf".
-- Se puede correr más de una vez y no borra nada.

alter table public.tanques_alquiler add column if not exists material text;
alter table public.tanques_alquiler add column if not exists tamano text;
alter table public.tanques_alquiler add column if not exists gas text;
alter table public.tanques_alquiler add column if not exists nota text;
alter table public.tanques_alquiler add column if not exists fabricante text;
alter table public.tanques_alquiler add column if not exists fecha_fabricacion date;

-- 1) Llena Material, Tamaño, Gas y Nota leyendo la descripción de hoy. Solo
--    los tanques que todavía no tienen nada de eso (la segunda vez no toca nada).
update public.tanques_alquiler t
   set material = case
                    when t.descripcion ~* '\maluminio\M' then 'Aluminio'
                    when t.descripcion ~* '\macero\M' then 'Acero'
                  end,
       tamano = (
         select case when m[1]::int = 63 then '60cf' else m[1]::int::text || 'cf' end
           from regexp_match(t.descripcion, '(\d{2,3})\s*(?:cf|pies)', 'i') as m
       ),
       gas = case
               when t.descripcion ~* '\mnitrox\M' then 'Nitrox'
               when t.descripcion ~* '\maire\M' then 'Aire'
             end,
       nota = nullif(trim((regexp_match(t.descripcion, '\(([^)]*)\)'))[1]), '')
 where t.descripcion is not null
   and t.material is null and t.tamano is null and t.gas is null and t.nota is null;

-- 2) Vuelve a escribir la descripción con el formato de siempre SOLO si la de
--    hoy ya venía en ese formato ("Aluminio 63cf · AIRE (amarillo)"), para que
--    los de 63cf pasen a decir 60cf. Las que dicen otra cosa no se tocan: se
--    arreglan al editar el tanque.
update public.tanques_alquiler t
   set descripcion = t.material || ' ' || t.tamano || ' · ' || upper(t.gas)
                     || coalesce(' (' || nullif(t.nota, '') || ')', '')
 where t.material is not null and t.tamano is not null and t.gas is not null
   and t.descripcion ~* '^\s*(aluminio|acero)\s+\d{2,3}\s*cf\s*·\s*(aire|nitrox)\s*(\([^)]*\))?\s*$'
   and t.descripcion is distinct from (
         t.material || ' ' || t.tamano || ' · ' || upper(t.gas)
         || coalesce(' (' || nullif(t.nota, '') || ')', '')
       );

-- Para que veas cómo quedó: los tanques activos a los que les falta algo
-- (esos se completan en Editar tanque).
select
  (select count(*) from public.tanques_alquiler where activo and material is not null and tamano is not null and gas is not null) as tanques_completos,
  (select count(*) from public.tanques_alquiler where activo and (material is null or tamano is null or gas is null)) as tanques_por_completar,
  (select string_agg(codigo || ': ' || coalesce(descripcion, 'sin descripción'), ' | ' order by codigo)
     from public.tanques_alquiler where activo and (material is null or tamano is null or gas is null)) as cuales_faltan;
