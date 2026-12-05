"use client";

import { useActionState, useState } from "react";
import type { EstadoFormulario } from "../actions";

type Accion = (estado: EstadoFormulario, datos: FormData) => Promise<EstadoFormulario>;

/** Botón principal para avanzar de estado (confirmar o marcar entregado). */
export function BotonEstado({ accion, texto }: { accion: Accion; texto: string }) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  return (
    <form action={enviar} className="flex-1">
      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-lg bg-marca-700 px-4 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {enviando ? "Guardando…" : texto}
      </button>
      {estado.error ? <p className="mt-1 text-sm text-red-700">{estado.error}</p> : null}
    </form>
  );
}

/** Anular con motivo obligatorio. */
export function AnularPedido({ accion }: { accion: Accion }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState(accion, {});
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="text-sm font-medium text-red-700 hover:underline"
      >
        Anular pedido
      </button>
    );
  }
  return (
    <form action={enviar} className="space-y-3 rounded-xl bg-red-50 p-4">
      <label htmlFor="motivo" className="block text-sm font-medium text-red-900">
        ¿Por qué se anula? El pedido no se borra: queda registrado como anulado.
      </label>
      <input
        id="motivo"
        name="motivo"
        required
        minLength={3}
        placeholder="Ej.: el cliente canceló"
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

/** Reabrir un pedido cerrado: pide el motivo. */
export function ReabrirPedido({ accion }: { accion: Accion }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState(accion, {});
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="text-sm font-medium text-stone-600 hover:underline"
      >
        Reabrir para corregir
      </button>
    );
  }
  return (
    <form action={enviar} className="space-y-3 rounded-xl bg-amber-50 p-4">
      <label htmlFor="motivo-reabrir" className="block text-sm font-medium text-amber-900">
        ¿Por qué se reabre? Queda registrado quién lo hizo y cuándo.
      </label>
      <input
        id="motivo-reabrir"
        name="motivo"
        required
        minLength={3}
        placeholder="Ej.: Juanca corrigió el precio del tomate"
        className="block w-full rounded-lg border border-amber-200 bg-white px-3 py-3 text-base"
      />
      {estado.error ? <p className="text-sm text-red-800">{estado.error}</p> : null}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={enviando}
          className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {enviando ? "Reabriendo…" : "Reabrir"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="px-3 py-2 text-sm">
          Cancelar
        </button>
      </div>
    </form>
  );
}
