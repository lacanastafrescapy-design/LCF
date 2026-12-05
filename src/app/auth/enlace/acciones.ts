"use server";

import { clienteSupabase } from "@/lib/supabase/servidor";

/**
 * Los correos que manda Supabase por defecto (invitación, contraseña) traen la sesión en
 * la parte "#" del enlace, que el servidor no ve. La página la lee y la manda acá para
 * guardarla en cookies. Supabase valida los tokens antes de aceptarlos.
 */
export async function guardarSesionDeEnlace(
  accessToken: string,
  refreshToken: string,
): Promise<{ ok: boolean }> {
  if (typeof accessToken !== "string" || typeof refreshToken !== "string") return { ok: false };
  if (!accessToken || !refreshToken || accessToken.length > 4096 || refreshToken.length > 512) {
    return { ok: false };
  }
  const supabase = await clienteSupabase();
  const { data, error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  return { ok: !error && Boolean(data.user) };
}
