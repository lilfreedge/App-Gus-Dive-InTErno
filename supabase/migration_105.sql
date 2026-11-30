-- migration_105.sql (V116)
-- Interruptor del app Gus Dive para los clientes (Control Estudiantes › Más ›
-- App Gus Dive). Prendida (true) = como hasta ahora. Apagada (false) = el app
-- no se puede instalar ni usar; los links de registro, interesados y buceos
-- siguen funcionando. Se puede correr más de una vez y no borra nada.
alter table public.app_config
  add column if not exists app_gus_activa boolean not null default true;
