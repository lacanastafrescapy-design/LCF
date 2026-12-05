import type { Metadata } from "next";
import Link from "next/link";
import { FormularioRecuperar } from "./Formulario";

export const metadata: Metadata = { title: "Crear o cambiar contraseña" };

export default function PaginaRecuperar() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-marca-50 px-4">
      <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <h1 className="text-xl font-semibold">Crear o cambiar tu contraseña</h1>
        <p className="text-sm text-stone-600">
          Te mandamos un enlace a tu correo para que elijas tu contraseña.
        </p>
        <FormularioRecuperar />
        <p className="text-center text-sm">
          <Link href="/login" className="text-stone-500 underline">
            Volver a ingresar
          </Link>
        </p>
      </div>
    </main>
  );
}
