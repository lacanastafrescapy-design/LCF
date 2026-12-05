"use client";

import { useActionState } from "react";
import { pedirEnlace, type EstadoRecuperar } from "./acciones";

export function FormularioRecuperar() {
  const [estado, enviar, enviando] = useActionState<EstadoRecuperar, FormData>(pedirEnlace, {});
  if (estado.enviado) {
    return (
      <p role="status" className="rounded-lg bg-marca-50 px-3 py-3 text-sm text-marca-800">
        Si ese correo tiene acceso, te llegó un mensaje para elegir tu contraseña. Revisá también la
        carpeta de spam.
      </p>
    );
  }
  return (
    <form action={enviar} className="space-y-4">
      <label className="block text-sm font-medium">
        Tu correo
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-3 text-base"
        />
      </label>
      {estado.error ? <p className="text-sm text-red-700">{estado.error}</p> : null}
      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-lg bg-marca-700 px-4 py-3 font-medium text-white disabled:opacity-60"
      >
        {enviando ? "Enviando…" : "Mandarme el enlace"}
      </button>
    </form>
  );
}
