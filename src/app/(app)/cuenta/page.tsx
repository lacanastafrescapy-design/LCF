import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/sesion";
import { ActivarHuella } from "./Huella";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function PaginaCuenta() {
  const usuario = await exigirUsuario();
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Mi cuenta</h1>
        <p className="text-sm text-stone-600">
          {usuario.nombre} · {usuario.email}
        </p>
      </div>

      <section className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-stone-200">
        <h2 className="font-medium">Entrar con huella</h2>
        <p className="text-sm text-stone-600">
          Guarda una llave en este celular para entrar con tu huella, tu cara o el PIN de bloqueo,
          sin escribir la contraseña. Hacelo una vez en cada celular o computadora.
        </p>
        <ActivarHuella />
      </section>

      <section className="space-y-2 rounded-xl bg-white p-4 ring-1 ring-stone-200">
        <h2 className="font-medium">Contraseña</h2>
        <Link href="/cuenta/contrasena" className="text-sm text-marca-700 underline">
          Cambiar mi contraseña
        </Link>
      </section>
    </div>
  );
}
