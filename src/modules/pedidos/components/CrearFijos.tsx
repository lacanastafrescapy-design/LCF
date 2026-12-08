"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { crearPedidosFijos } from "@/modules/pedidos/actions";

export function CrearFijos({ fecha, cantidad }: { fecha: string; cantidad: number }) {
  const [pendiente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const router = useRouter();

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pendiente || cantidad === 0}
        onClick={() =>
          iniciar(async () => {
            const r = await crearPedidosFijos(fecha);
            const creados = r.creados ?? 0;
            setAviso(
              r.error
                ? { ok: false, texto: `${creados ? `Se crearon ${creados}. ` : ""}${r.error}` }
                : {
                    ok: true,
                    texto: `Listo: ${creados} pedido${creados === 1 ? "" : "s"} creado${creados === 1 ? "" : "s"}.`,
                  },
            );
            router.refresh();
          })
        }
        className="w-full rounded-lg bg-marca-700 px-4 py-3 text-sm font-medium text-white hover:bg-marca-800 disabled:opacity-50"
      >
        {pendiente
          ? "Creando…"
          : cantidad === 0
            ? "Todas tienen su pedido"
            : `Crear ${cantidad} pedido${cantidad === 1 ? "" : "s"} fijo${cantidad === 1 ? "" : "s"}`}
      </button>
      {aviso ? (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-sm ${aviso.ok ? "bg-marca-50 text-marca-800" : "bg-red-50 text-red-800"}`}
        >
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}
