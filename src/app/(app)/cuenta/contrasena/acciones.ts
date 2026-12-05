"use server";

import { redirect } from "next/navigation";
import { clienteSupabase } from "@/lib/supabase/servidor";

export type EstadoContrasena = { error?: string };

export async function guardarContrasena(
  _: EstadoContrasena,
  datos: FormData,
): Promise<EstadoContrasena> {
  const nueva = String(datos.get("nueva") ?? "");
  const repetir = String(datos.get("repetir") ?? "");
  if (nueva.length < 8) return { error: "La contraseña tiene que tener al menos 8 caracteres." };
  if (nueva !== repetir) return { error: "Las dos contraseñas no coinciden." };
  const supabase = await clienteSupabase();
  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) {
    if (/session/i.test(error.message)) return { error: "Tu sesión venció. Pedí un enlace nuevo." };
    if (/different|same/i.test(error.message))
      return { error: "Elegí una contraseña distinta a la anterior." };
    return { error: "No se pudo guardar. Probá con otra contraseña." };
  }
  redirect("/?contrasena=1");
}
