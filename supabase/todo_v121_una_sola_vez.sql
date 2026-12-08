-- =====================================================================
-- todo_v121_una_sola_vez.sql -- V121: migration_107 y migration_108 juntas.
-- Pégalo completo en Supabase › SQL Editor y dale Run. Se puede correr más
-- de una vez. No borra nada.
-- =====================================================================

-- V120 (maqueta V124, "15. A"): el manual del curso (PDF) puede pesar hasta
-- 50 MB. Los archivos de los estudiantes (fotos, cédulas) se guardan en el
-- mismo lugar; antes el máximo era 10 MB. 50 MB es lo máximo por archivo en el
-- plan gratis de Supabase. Se puede correr más de una vez y no borra nada.
update storage.buckets set file_size_limit = 52428800 where id = 'estudiantes-docs';

-- =====================================================================
-- migration_108.sql -- V121. Copia en el Drive de los documentos de cada
-- estudiante. Se puede correr más de una vez. No borra nada.
--
-- Maqueta V126, "4. ok. El drive es un gmail. Para cada estudiante tenemos
-- una carpeta...". est_drive: una fila por persona con la carpeta del Drive,
-- qué archivos ya se copiaron y si hubo algún error. La escribe solo el
-- servidor; en la ficha la ve quien tiene acceso a Control Estudiantes.
-- =====================================================================
create table if not exists public.est_drive (
  buzo_id uuid primary key references public.viajes_buzos(id) on delete cascade,
  carpeta text,
  url text,
  archivos jsonb not null default '{}'::jsonb,
  en timestamptz not null default now(),
  error text
);
alter table public.est_drive enable row level security;
drop policy if exists "est_drive ver" on public.est_drive;
create policy "est_drive ver" on public.est_drive for select to authenticated using (public.est_puede());
