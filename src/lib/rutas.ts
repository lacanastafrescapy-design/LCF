/** Rutas que se pueden ver sin iniciar sesión. */
export const RUTAS_PUBLICAS = ["/login", "/auth"] as const;

export function esRutaPublica(ruta: string): boolean {
  return RUTAS_PUBLICAS.some((p) => ruta === p || ruta.startsWith(`${p}/`));
}

/**
 * Destino seguro después del login: solo rutas internas de la app.
 * Evita redirecciones a otros sitios (por ejemplo "//sitio-malo.com").
 */
export function destinoSeguro(valor: unknown): string {
  if (typeof valor !== "string") return "/";
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.startsWith("/\\")) return "/";
  if (esRutaPublica(valor)) return "/";
  return valor;
}
