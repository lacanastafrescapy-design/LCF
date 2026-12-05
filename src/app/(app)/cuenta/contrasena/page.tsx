import type { Metadata } from "next";
import { FormularioContrasena } from "./Formulario";

export const metadata: Metadata = { title: "Tu contraseña" };

export default function PaginaContrasena() {
  return (
    <div className="mx-auto max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
      <h1 className="text-xl font-semibold">Elegí tu contraseña</h1>
      <FormularioContrasena />
    </div>
  );
}
