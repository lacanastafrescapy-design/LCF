"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";

export type EstadoRecuperar = { error?: string; enviado?: boolean };

/** Manda el correo para crear o cambiar la contraseña. No revela si el correo existe. */
export async function pedirEnlace(_: EstadoRecuperar, datos: FormData): Promise<EstadoRecuperar> {
  const email = z.email().safeParse(
    String(datos.get("email") ?? "")
      .trim()
      .toLowerCase(),
  );
  if (!email.success) return { error: "Escribí un correo válido." };
  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const supabase = await clienteSupabase();
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${origen}/auth/confirmar`,
  });
  return { enviado: true };
}
