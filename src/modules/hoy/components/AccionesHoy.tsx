"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { cambiarEstadoRapido } from "@/modules/pedidos/actions";
import type { EstadoPedido } from "@/modules/pedidos/rules";

/** Botones de un toque de cada tarjeta de Hoy: Entregado, Confirmar, Cobrar y Ver. */
export function AccionesHoy({
  id,
  clienteId,
  estado,
  pendiente,
  puedeEntregar,
  puedeConfirmar,
  puedeCobrar,
}: {
  id: string;
  clienteId: string;
  estado: EstadoPedido;
  pendiente: number | null;
  puedeEntregar: boolean;
  puedeConfirmar: boolean;
  puedeCobrar: boolean;
}) {
  const [enviando, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const abierto = estado === "tomado" || estado === "confirmado";

  function cambiar(nuevo: "confirmado" | "entregado") {
    setError(null);
    iniciar(async () => {
      const r = await cambiarEstadoRapido(id, nuevo).catch(() => ({
        error: "No se pudo guardar. Probá de nuevo.",
      }));
      if (r.error) setError(r.error);
    });
  }

  const boton =
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold disabled:opacity-50";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {abierto && puedeEntregar ? (
          <button
            type="button"
            disabled={enviando}
            onClick={() => cambiar("entregado")}
            className={`${boton} bg-marca-700 text-white hover:bg-marca-800`}
          >
            {enviando ? "Guardando…" : "✓ Entregado"}
          </button>
        ) : null}
        {estado === "tomado" && puedeConfirmar ? (
          <button
            type="button"
            disabled={enviando}
            onClick={() => cambiar("confirmado")}
            className={`${boton} bg-sky-100 text-sky-900 hover:bg-sky-200`}
          >
            Confirmar
          </button>
        ) : null}
        {pendiente !== null && pendiente > 0 && puedeCobrar ? (
          <Link
            href={`/cobros/nuevo?cliente=${clienteId}`}
            className={`${boton} bg-citrico-100 text-citrico-700 hover:brightness-95`}
          >
            Cobrar
          </Link>
        ) : null}
        <Link
          href={`/pedidos/${id}`}
          className={`${boton} border border-stone-300 bg-white text-stone-700 hover:bg-stone-50`}
        >
          Ver
        </Link>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
