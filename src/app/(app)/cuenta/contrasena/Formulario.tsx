"use client";

import { useActionState } from "react";
import { guardarContrasena, type EstadoContrasena } from "./acciones";

const campo = "mt-1 block w-full rounded-lg border border-stone-300 px-3 py-3 text-base";

export function FormularioContrasena() {
  const [estado, enviar, enviando] = useActionState<EstadoContrasena, FormData>(
    guardarContrasena,
    {},
  );
  return (
    <form action={enviar} className="space-y-4">
      <label className="block text-sm font-medium">
        Contraseña nueva
        <input
          name="nueva"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className={campo}
        />
      </label>
      <label className="block text-sm font-medium">
        Repetila
        <input
          name="repetir"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className={campo}
        />
      </label>
      {estado.error ? <p className="text-sm text-red-700">{estado.error}</p> : null}
      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-lg bg-marca-700 px-4 py-3 font-medium text-white disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Guardar contraseña"}
      </button>
      <p className="text-xs text-stone-500">
        Tip: dejá que el celular la guarde. Así después entrás con tu huella.
      </p>
    </form>
  );
}
