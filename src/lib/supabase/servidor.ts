import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { configSupabase } from "@/lib/env";

/** Cliente de Supabase con la sesión del usuario (respeta RLS). Para páginas y acciones. */
export async function clienteSupabase() {
  // cookies() primero: marca la página como dinámica (depende de la sesión de cada persona).
  const almacen = await cookies();
  const config = configSupabase();
  if (!config) throw new Error("Supabase no está configurado. Revisá las variables de entorno.");
  return createServerClient(config.url, config.clave, {
    cookies: {
      getAll: () => almacen.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) almacen.set(name, value, options);
        } catch {
          // En componentes de servidor no se pueden escribir cookies; el proxy renueva la sesión.
        }
      },
    },
  });
}
