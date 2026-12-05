import Image from "next/image";
import type { Metadata } from "next";
import { configSupabase } from "@/lib/env";
import { FormularioLogin } from "./FormularioLogin";
import { BotonHuella } from "./BotonHuella";
import { destinoSeguro } from "@/lib/rutas";

export const metadata: Metadata = { title: "Ingresar" };

import Link from "next/link";

type Props = { searchParams: Promise<{ volver?: string; motivo?: string }> };

export default async function PaginaLogin({ searchParams }: Props) {
  const { volver, motivo } = await searchParams;
  const configurado = configSupabase() !== null;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-marca-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <h1 className="mb-6">
          <Image
            src="/marca/logo.png"
            alt="La Canasta Fresca"
            width={639}
            height={626}
            priority
            className="mx-auto h-auto w-48"
          />
          <span className="mt-2 block text-center text-sm text-stone-600">
            Centro de operaciones
          </span>
        </h1>
        {motivo === "sin-acceso" ? (
          <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Tu cuenta no tiene acceso habilitado. Pedile acceso al dueño.
          </p>
        ) : null}
        {motivo === "enlace-vencido" ? (
          <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            El enlace venció o ya se usó. Pedí uno nuevo abajo.
          </p>
        ) : null}
        {configurado ? (
          <>
            <BotonHuella destino={destinoSeguro(volver)} />
            <div className="my-4 flex items-center gap-3 text-xs text-stone-400">
              <span className="h-px flex-1 bg-stone-200" />o con tu contraseña
              <span className="h-px flex-1 bg-stone-200" />
            </div>
            <FormularioLogin volver={volver} />
            <p className="mt-4 text-center text-sm">
              <Link href="/login/recuperar" className="text-marca-700 underline">
                ¿Primera vez o te olvidaste la contraseña?
              </Link>
            </p>
          </>
        ) : (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Falta configurar la conexión con Supabase (variables NEXT_PUBLIC_SUPABASE_URL y
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).
          </p>
        )}
      </div>
    </main>
  );
}
