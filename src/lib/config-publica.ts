/**
 * Datos PÚBLICOS del proyecto de Supabase de desarrollo. No son secretos: sin una sesión
 * válida no dan acceso a ningún dato, porque toda tabla tiene RLS.
 * Las variables de entorno NEXT_PUBLIC_SUPABASE_* tienen prioridad sobre estos valores.
 */
export const SUPABASE_PUBLICO = {
  url: "https://qkfbqrriimgwmvjcumoz.supabase.co",
  clave: "sb_publishable_Xpyvv2CQ2rDDnWQKwG9vQQ_Uwk74T69",
} as const;
