"use client";

import { useState, useSyncExternalStore } from "react";
import { clienteNavegador, soportaHuella } from "@/lib/supabase/navegador";

const nada = () => () => {};

/** "Entrar con huella": usa la llave de acceso guardada en el celular. */
export function BotonHuella({ destino }: { destino: string }) {
  const disponible = useSyncExternalStore(nada, soportaHuella, () => false);
  const [estado, setEstado] = useState<"listo" | "esperando" | "error">("listo");

  if (!disponible) return null;

  async function entrar() {
    setEstado("esperando");
    const { error } = await clienteNavegador().auth.signInWithPasskey();
    if (error) {
      setEstado("error");
      return;
    }
    window.location.assign(destino);
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={entrar}
        disabled={estado === "esperando"}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-marca-700 px-4 py-3 font-medium text-marca-800 hover:bg-marca-50 disabled:opacity-50"
      >
        <span aria-hidden>🔐</span>
        {estado === "esperando" ? "Esperando la huella…" : "Entrar con huella"}
      </button>
      {estado === "error" ? (
        <p role="alert" className="text-center text-sm text-red-700">
          No se pudo entrar con la huella. Si todavía no la activaste, entrá con tu contraseña y
          activala en Mi cuenta.
        </p>
      ) : null}
    </div>
  );
}
