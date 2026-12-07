-- Todo lo pendiente hasta la V119, junto (se puede correr más de una vez y no
-- borra nada). Si ya corriste migration_105 antes, no pasa nada.

-- ===== migration_105.sql (V116: interruptor del app Gus Dive)
-- migration_105.sql (V116)
-- Interruptor del app Gus Dive para los clientes (Control Estudiantes › Más ›
-- App Gus Dive). Prendida (true) = como hasta ahora. Apagada (false) = el app
-- no se puede instalar ni usar; los links de registro, interesados y buceos
-- siguen funcionando. Se puede correr más de una vez y no borra nada.
alter table public.app_config
  add column if not exists app_gus_activa boolean not null default true;

-- ===== migration_106.sql (V119: link del grupo de WhatsApp de cada curso)
alter table public.est_fechas add column if not exists link_grupo text;
