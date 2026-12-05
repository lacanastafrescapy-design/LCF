"use client";

import { useActionState } from "react";
import type { EstadoProveedor } from "../actions";

type Accion = (e: EstadoProveedor, d: FormData) => Promise<EstadoProveedor>;
const campo = "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base";

export function FormularioProveedor({ accion, clave }: { accion: Accion; clave: string }) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  return (
    <form
      action={enviar}
      className="space-y-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200"
    >
      <input type="hidden" name="clave" value={clave} />
      <p className="font-medium">Nuevo proveedor</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          Nombre
          <input name="nombre" required placeholder="Ej.: Juanca" className={campo} />
        </label>
        <label className="block text-sm">
          Celular (WhatsApp)
          <input name="telefono" inputMode="tel" placeholder="0981 123 456" className={campo} />
        </label>
      </div>
      <label className="block text-sm">
        Notas
        <input name="notas" placeholder="Ej.: entrega en el Mercado 4" className={campo} />
      </label>
      {estado.error ? <p className="text-sm text-red-700">{estado.error}</p> : null}
      <button
        type="submit"
        disabled={enviando}
        className="rounded-lg bg-marca-700 px-4 py-2.5 font-medium text-white disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Guardar proveedor"}
      </button>
    </form>
  );
}

export function BotonArmar({
  accion,
  clave,
  fecha,
  proveedores,
  pedidos,
}: {
  accion: Accion;
  clave: string;
  fecha: string;
  proveedores: { id: string; nombre: string }[];
  pedidos: number;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  return (
    <form action={enviar} className="space-y-3">
      <input type="hidden" name="clave" value={clave} />
      <input type="hidden" name="fecha" value={fecha} />
      {proveedores.length > 1 ? (
        <label className="block text-sm">
          Proveedor
          <select name="proveedor" className={campo}>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="proveedor" value={proveedores[0]?.id ?? ""} />
      )}
      {estado.error ? <p className="text-sm text-red-700">{estado.error}</p> : null}
      <button
        type="submit"
        disabled={enviando || pedidos === 0}
        className="w-full rounded-lg bg-marca-700 px-4 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {enviando
          ? "Armando…"
          : `Cerrar lista y enviar a ${proveedores.length === 1 ? proveedores[0]!.nombre : "proveedor"} (${pedidos} pedido${pedidos === 1 ? "" : "s"})`}
      </button>
      <p className="text-xs text-stone-500">
        Los pedidos incluidos pasan a <strong>Confirmado</strong>. Si después entra otro pedido para
        la misma fecha, se arma un pedido extra solo con ese.
      </p>
    </form>
  );
}
