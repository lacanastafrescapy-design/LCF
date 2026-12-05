"use client";

import { createBrowserClient } from "@supabase/ssr";
import { configSupabase } from "@/lib/env";

/**
 * Cliente de Supabase para el navegador. Solo para lo que necesita el celular mismo
 * (la huella / llave de acceso). Guarda la sesión en las mismas cookies que el servidor.
 */
export function clienteNavegador() {
  const config = configSupabase();
  if (!config) throw new Error("Supabase no está configurado.");
  return createBrowserClient(config.url, config.clave);
}

/** ¿Este navegador puede usar llaves de acceso (huella, cara o PIN del celular)? */
export function soportaHuella(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
}
