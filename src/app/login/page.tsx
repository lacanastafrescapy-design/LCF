import type { Metadata } from "next";
import { configSupabase } from "@/lib/env";
import { FormularioLogin } from "./FormularioLogin";

export const metadata: Metadata = { title: "Ingresar" };

type Props = { searchParams: Promise<{ volver?: string; motivo?: string }> };

export default async function PaginaLogin({ searchParams }: Props) {
  const { volver, motivo } = await searchParams;
  const configurado = configSupabase() !== null;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-marca-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <h1 className="text-xl font-semibold text-marca-800">LCF OS</h1>
        <p className="mb-6 text-sm text-stone-600">Centro de operaciones de La Canasta Fresca</p>
        {motivo === "sin-acceso" ? (
          <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Tu cuenta no tiene acceso habilitado. Pedile acceso al dueño.
          </p>
        ) : null}
        {configurado ? (
          <FormularioLogin volver={volver} />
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
