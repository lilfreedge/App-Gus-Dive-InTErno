-- =====================================================================
-- todo_v138_una_sola_vez.sql -- TODO el SQL que falta, en un solo archivo.
-- Pégalo completo en Supabase › SQL Editor y dale Run una vez.
-- Trae: migration_123 (V138, el Excel original de cada inventario).
-- Necesita lo de la V134 (todo_v134_una_sola_vez.sql), que ya corriste.
-- Se puede correr más de una vez y no borra nada.
-- =====================================================================

-- ============ migration_123.sql ============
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

