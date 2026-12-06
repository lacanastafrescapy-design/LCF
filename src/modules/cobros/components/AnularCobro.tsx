"use client";

import { useActionState, useState } from "react";
import type { EstadoCobro } from "../actions";

export function AnularCobro({
  accion,
}: {
  accion: (estado: EstadoCobro, datos: FormData) => Promise<EstadoCobro>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState(accion, {});
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="text-sm font-medium text-red-700 hover:underline"
      >
        Anular cobro
      </button>
    );
  }
  return (
    <form action={enviar} className="space-y-3 rounded-xl bg-red-50 p-4">
      <label htmlFor="motivo" className="block text-sm font-medium text-red-900">
        ¿Por qué se anula? No se borra: queda registrado como anulado y vuelve a sumar a la deuda.
      </label>
      <input
        id="motivo"
        name="motivo"
        required
        minLength={3}
        placeholder="Ej.: se cargó al cliente equivocado"
        className="block w-full rounded-lg border border-red-200 bg-white px-3 py-3 text-base"
      />
      {estado.error ? <p className="text-sm text-red-800">{estado.error}</p> : null}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={enviando}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {enviando ? "Anulando…" : "Anular"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="px-3 py-2 text-sm">
          Cancelar
        </button>
      </div>
    </form>
  );
}
