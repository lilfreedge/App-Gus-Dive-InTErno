// V116 (maqueta V118, "236. sí"): el interruptor del app Gus Dive para los
// clientes (app_config.app_gus_activa, migration_105). Si la columna todavía
// no existe (falta el SQL) o no se puede leer, el app sigue prendida, como
// hasta ahora.
export async function appGusActiva(s) {
  const { data, error } = await s.from("app_config").select("app_gus_activa").eq("id", true).maybeSingle();
  if (error) return true;
  return data?.app_gus_activa !== false;
}
