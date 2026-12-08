/**
 * Datos PÚBLICOS del proyecto de Supabase de desarrollo. No son secretos: sin una sesión
 * válida no dan acceso a ningún dato, porque toda tabla tiene RLS.
 * Las variables de entorno NEXT_PUBLIC_SUPABASE_* tienen prioridad sobre estos valores.
 */
export const SUPABASE_PUBLICO = {
  url: "https://qkfbqrriimgwmvjcumoz.supabase.co",
  clave: "sb_publishable_Xpyvv2CQ2rDDnWQKwG9vQQ_Uwk74T69",
} as const;

/**
 * ID PÚBLICO del cliente de Google (OAuth) con el que la app sube los PDF de facturas al
 * Drive del dueño (permiso drive.file: solo ve los archivos que crea la app). No es secreto.
 * Vacío = todavía no se configuró; la factura se guarda igual en la app.
 */
export const GOOGLE_CLIENT_ID = "";

/** Dirección pública de la app: el marcador "LCF Facturar" solo le habla a este origen. */
export const ORIGEN_APP = "https://lcf.lacanastafresca-py.workers.dev";
