"use client";

import { useState, useSyncExternalStore } from "react";
import { clienteNavegador, soportaHuella } from "@/lib/supabase/navegador";

const nada = () => () => {};

/** Activa la huella (llave de acceso) en este celular o computadora. */
export function ActivarHuella() {
  const disponible = useSyncExternalStore(nada, soportaHuella, () => true);
  const [estado, setEstado] = useState<"listo" | "esperando" | "ok" | "ya" | "error">("listo");

  if (!disponible) {
    return (
      <p className="text-sm text-stone-600">
        Este navegador no permite entrar con huella. Probá desde Chrome en tu celular.
      </p>
    );
  }

  async function activar() {
    setEstado("esperando");
    const { error } = await clienteNavegador().auth.registerPasskey();
    if (!error) setEstado("ok");
    else if (error.code === "webauthn_credential_exists") setEstado("ya");
    else setEstado("error");
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={activar}
        disabled={estado === "esperando"}
        className="rounded-lg bg-marca-700 px-4 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-50"
      >
        {estado === "esperando" ? "Esperando la huella…" : "Activar huella en este dispositivo"}
      </button>
      {estado === "ok" ? (
        <p role="status" className="text-sm text-marca-800">
          ¡Listo! La próxima vez tocá &quot;Entrar con huella&quot; en la pantalla de ingreso.
        </p>
      ) : null}
      {estado === "ya" ? (
        <p role="status" className="text-sm text-marca-800">
          Este dispositivo ya tiene la huella activada.
        </p>
      ) : null}
      {estado === "error" ? (
        <p role="alert" className="text-sm text-red-700">
          No se pudo activar. Si cancelaste, probá de nuevo; tu celular tiene que tener huella o
          bloqueo de pantalla configurado.
        </p>
      ) : null}
    </div>
  );
}
