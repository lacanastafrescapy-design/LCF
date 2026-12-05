import { z } from "zod";
import { SUPABASE_PUBLICO } from "./config-publica";

const esquema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    message: "NEXT_PUBLIC_SUPABASE_URL debe ser la URL del proyecto de Supabase",
  }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20, { message: "Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" }),
});

export type ConfigSupabase = { url: string; clave: string };

/**
 * Lee la configuración pública de Supabase. Devuelve null si falta, para que la app muestre
 * un aviso claro en lugar de fallar.
 */
export function configSupabase(
  entorno: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || SUPABASE_PUBLICO.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLICO.clave,
  },
): ConfigSupabase | null {
  const resultado = esquema.safeParse(entorno);
  if (!resultado.success) return null;
  return {
    url: resultado.data.NEXT_PUBLIC_SUPABASE_URL,
    clave: resultado.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}
