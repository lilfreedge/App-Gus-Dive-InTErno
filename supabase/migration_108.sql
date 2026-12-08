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
