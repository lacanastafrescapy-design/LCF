"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { destinoSeguro } from "@/lib/rutas";

const esquemaLogin = z.object({
  email: z.email({ message: "Escribí un correo válido." }).transform((v) => v.trim().toLowerCase()),
  contrasena: z.string().min(1, { message: "Escribí tu contraseña." }),
  volver: z.string().optional(),
});

export type EstadoLogin = { error?: string };

export async function iniciarSesion(_: EstadoLogin, datos: FormData): Promise<EstadoLogin> {
  const resultado = esquemaLogin.safeParse({
    email: datos.get("email"),
    contrasena: datos.get("contrasena"),
    volver: datos.get("volver") ?? undefined,
  });
  if (!resultado.success) {
    return { error: resultado.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await clienteSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: resultado.data.email,
    password: resultado.data.contrasena,
  });
  if (error || !data.user) {
    // Mensaje único: no revela si el correo existe.
    return { error: "Correo o contraseña incorrectos." };
  }

  const { data: perfil } = await supabase
    .from("usuarios")
    .select("activo")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!perfil?.activo) {
    await supabase.auth.signOut();
    return { error: "Tu cuenta no está habilitada en LCF OS. Pedile acceso al dueño." };
  }

  redirect(destinoSeguro(resultado.data.volver));
}

export async function cerrarSesion() {
  const supabase = await clienteSupabase();
  await supabase.auth.signOut();
  redirect("/login");
}
