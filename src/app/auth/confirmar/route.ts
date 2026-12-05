import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { clienteSupabase } from "@/lib/supabase/servidor";

const TIPOS: EmailOtpType[] = ["invite", "recovery", "email", "magiclink", "signup"];

/**
 * Enlace de los correos de invitación y de contraseña. Verifica el código y lleva a elegir
 * la contraseña. Acepta `token_hash` (plantillas de correo) o `code` (flujo PKCE).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;
  const codigo = url.searchParams.get("code");
  const supabase = await clienteSupabase();

  let ok = false;
  if (tokenHash && tipo && TIPOS.includes(tipo)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo });
    ok = !error;
  } else if (codigo) {
    const { error } = await supabase.auth.exchangeCodeForSession(codigo);
    ok = !error;
  }
  const destino = new URL(ok ? "/cuenta/contrasena" : "/login?motivo=enlace-vencido", url.origin);
  return NextResponse.redirect(destino);
}
