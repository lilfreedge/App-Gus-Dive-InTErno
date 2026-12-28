-- migration_125.sql -- V142 (28-dic-2026). App Equipos de clientes: quien
-- tiene "Solo ver" puede DEJAR notas internas en las órdenes ("para los
-- usuarios que tengan el rol de ver, que puedan dejar notas internas en las
-- órdenes, solo eso").
--
-- 28-dic, después: "que puedan deshacer su propia nota, sí".
--
-- La migration_119 le puso a todas las tablas "Solo ver no crea" y "Solo ver
-- no borra". Aquí se le quitan SOLO a la tabla de notas internas. Siguen las
-- reglas de siempre: cada quien escribe a su nombre (user_id = el que está
-- entrando) y quita solo las suyas (el Titular y los administradores, todas).
-- Quien tiene Solo ver sigue sin poder cambiar notas ni hacer nada más.
--
-- Se puede correr más de una vez y no borra datos. Si algún día se vuelve a
-- correr la migration_119, hay que correr esta otra vez después.

do $$
begin
  execute 'drop policy if exists "Solo ver no crea" on public.ordenes_notas_internas';
  execute 'drop policy if exists "Solo ver no borra" on public.ordenes_notas_internas';
exception when undefined_table then
  raise notice 'Sin la tabla ordenes_notas_internas (migration_75): no hay nada que cambiar.';
end $$;
