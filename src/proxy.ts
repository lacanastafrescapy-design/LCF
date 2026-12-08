import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { configSupabase } from "@/lib/env";
import { esRutaPublica } from "@/lib/rutas";

/**
 * Corre antes de cada página: renueva la sesión de Supabase y manda al login a quien no
 * inició sesión. Los permisos finos se verifican en cada página y en la base (RLS).
 */
export async function proxy(request: NextRequest) {
  const config = configSupabase();
  const ruta = request.nextUrl.pathname;

  // Sin configuración no hay sesión posible: solo se muestra el login con el aviso.
  if (!config) {
    if (esRutaPublica(ruta)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let respuesta = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.clave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        for (const { name, value } of lista) request.cookies.set(name, value);
        respuesta = NextResponse.next({ request });
        for (const { name, value, options } of lista) respuesta.cookies.set(name, value, options);
      },
    },
  });

  // getClaims verifica la firma de la sesión en el servidor de la app (sin viajar a Supabase en
  // cada pantalla) y la renueva si está por vencer.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims.sub;

  if (!user && !esRutaPublica(ruta)) {
    const destino = new URL("/login", request.url);
    destino.searchParams.set("volver", ruta + request.nextUrl.search);
    return NextResponse.redirect(destino);
  }

  return respuesta;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|.*\\.(?:png|jpg|svg|webp|ico)$).*)",
  ],
};
