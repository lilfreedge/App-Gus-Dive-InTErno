-- =====================================================================
-- migration_112.sql -- V122. El número de miembro SNSI y la firma de cada
-- instructor (maqueta V137/V138: "el número del instructor... esta info la
-- puede coger desde la info del instructor"; "cada teoría debe tener firma
-- del instructor y del estudiante"). Se puede correr más de una vez. No
-- borra nada. La firma es una imagen en el almacenamiento estudiantes-docs
-- (carpeta instructores/).
-- =====================================================================
alter table public.est_instructores add column if not exists snsi text;
alter table public.est_instructores add column if not exists firma text;
