-- =====================================================================
-- migration_123.sql -- V138. Se puede correr más de una vez. No borra ni
-- cambia datos que ya existan.
--
-- Inventario ADMcloud: "me interesa que cada inventario en el historial
-- guarde también el reporte inicial que uno importa dentro del app, para
-- verificar en caso de ser necesario".
--
--   (1) inv_conteos.archivo_ruta: dónde quedó guardado el Excel original.
--   (2) Carpeta privada "inventario" (hasta 20 MB por archivo): la ven y
--       suben los que tienen acceso a Inventario; solo el Titular o un
--       administrador la borra (al borrar un inventario abierto).
-- =====================================================================

-- (1) -----------------------------------------------------------------------
alter table public.inv_conteos add column if not exists archivo_ruta text;

-- (2) -----------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('inventario', 'inventario', false, 20971520)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists "inventario archivos ver" on storage.objects;
create policy "inventario archivos ver" on storage.objects
  for select to authenticated using (bucket_id = 'inventario' and public.inv_puede());
drop policy if exists "inventario archivos subir" on storage.objects;
create policy "inventario archivos subir" on storage.objects
  for insert to authenticated with check (bucket_id = 'inventario' and public.inv_puede());
drop policy if exists "inventario archivos borrar" on storage.objects;
create policy "inventario archivos borrar" on storage.objects
  for delete to authenticated using (bucket_id = 'inventario' and public.inv_jefe());

