import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { clienteSupabase } from "@/lib/supabase/servidor";

export type UsuarioActual = {
  id: string;
  email: string;
  nombre: string;
  rol: string;
};

/**
 * Usuario de LCF OS con sesión iniciada, o null. Una cuenta de Supabase sin perfil activo en
 * la tabla usuarios no cuenta como usuario: no tiene acceso a nada.
 */
export const usuarioActual = cache(async (): Promise<UsuarioActual | null> => {
  const supabase = await clienteSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("usuarios")
    .select("id, email, nombre, rol, activo")
    .eq("id", user.id)
    .maybeSingle();
  if (error || !data || !data.activo) return null;
  return { id: data.id, email: data.email, nombre: data.nombre, rol: data.rol };
});

/** Para páginas protegidas: devuelve el usuario o manda al login. */
export async function exigirUsuario(): Promise<UsuarioActual> {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login?motivo=sin-acceso");
  return usuario;
}
