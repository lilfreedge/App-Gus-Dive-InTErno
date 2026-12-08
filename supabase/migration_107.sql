-- V120 (maqueta V124, "15. A"): el manual del curso (PDF) puede pesar hasta
-- 50 MB. Los archivos de los estudiantes (fotos, cédulas) se guardan en el
-- mismo lugar; antes el máximo era 10 MB. 50 MB es lo máximo por archivo en el
-- plan gratis de Supabase. Se puede correr más de una vez y no borra nada.
update storage.buckets set file_size_limit = 52428800 where id = 'estudiantes-docs';
