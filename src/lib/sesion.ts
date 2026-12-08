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
  // Firma verificada localmente (sin viaje a Supabase Auth); el perfil activo se confirma en la base.
  const { data: sesion } = await supabase.auth.getClaims();
  const id = sesion?.claims.sub;
  if (!id) return null;

  const { data, error } = await supabase
    .from("usuarios")
    .select("id, email, nombre, rol, activo")
    .eq("id", id)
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

/** Códigos de permiso del usuario actual (por ejemplo "clientes.crear"). */
export const permisosActuales = cache(async (): Promise<Set<string>> => {
  const usuario = await usuarioActual();
  if (!usuario) return new Set();
  const supabase = await clienteSupabase();
  const { data } = await supabase.from("permisos_rol").select("permiso").eq("rol", usuario.rol);
  return new Set((data ?? []).map((f) => f.permiso as string));
});

/** Para acciones del servidor: exige sesión y un permiso; si falta, devuelve el motivo. */
export async function verificarPermiso(
  permiso: string,
): Promise<{ usuario: UsuarioActual } | { error: string }> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };
  const permisos = await permisosActuales();
  if (!permisos.has(permiso)) return { error: "No tenés permiso para hacer esto." };
  return { usuario };
}
