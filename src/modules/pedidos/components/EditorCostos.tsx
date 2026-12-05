"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { formatearGs, interpretarGs, sumarGs, subtotalRenglon } from "@/lib/dinero";
import { aplicarMargen, ganancia, interpretarCantidad, mostrarCantidad } from "../rules";
import type { EstadoFormulario } from "../actions";

type Renglon = {
  id: string;
  producto_id: string;
  descripcion: string;
  unidad: string;
  cantidad: number;
  precio_unitario: number;
  costo_unitario: number | null;
};

type Props = {
  accion: (estado: EstadoFormulario, datos: FormData) => Promise<EstadoFormulario>;
  pedido: {
    cliente_id: string;
    fecha_entrega: string;
    envio: number;
    notas: string | null;
    renglones: Renglon[];
  };
  margen: number;
  redondeo: number;
  volver: string;
};

type Linea = { r: Renglon; cantidad: string; costo: string; precio: string; precioTocado: boolean };

const miles = (n: number) => formatearGs(n).replace("Gs. ", "");
const campo =
  "block w-full rounded-lg border border-stone-300 bg-white px-2 py-2 text-right text-base tabular-nums";

export function EditorCostos({ accion, pedido, margen, redondeo, volver }: Props) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [lineas, setLineas] = useState<Linea[]>(
    pedido.renglones.map((r) => ({
      r,
      cantidad: mostrarCantidad(r.cantidad),
      costo: r.costo_unitario === null ? "" : miles(r.costo_unitario),
      precio: miles(r.precio_unitario),
      precioTocado: r.costo_unitario !== null,
    })),
  );

  const cambiar = (i: number, cambio: Partial<Linea>) =>
    setLineas((ls) =>
      ls.map((l, j) => {
        if (j !== i) return l;
        const nueva = { ...l, ...cambio };
        // Con costo nuevo y precio no tocado a mano: sugiere costo + margen.
        if (cambio.costo !== undefined && !nueva.precioTocado) {
          const costo = interpretarGs(nueva.costo);
          if (costo !== null && costo >= 0)
            nueva.precio = miles(aplicarMargen(costo, margen, redondeo));
        }
        return nueva;
      }),
    );

  const aplicarATodo = () =>
    setLineas((ls) =>
      ls.map((l) => {
        const costo = interpretarGs(l.costo);
        return costo === null || costo < 0
          ? l
          : { ...l, precio: miles(aplicarMargen(costo, margen, redondeo)), precioTocado: false };
      }),
    );

  const calc = lineas.map((l) => {
    const cantidad = interpretarCantidad(l.cantidad);
    const costo = l.costo.trim() === "" ? null : interpretarGs(l.costo);
    const precio = interpretarGs(l.precio);
    return {
      cantidad,
      costo,
      precio,
      valido:
        cantidad !== null &&
        precio !== null &&
        precio >= 0 &&
        (l.costo.trim() === "" || (costo !== null && costo >= 0)),
      venta: cantidad !== null && precio !== null ? subtotalRenglon(cantidad, precio) : 0,
      costoTotal: cantidad !== null && costo !== null ? subtotalRenglon(cantidad, costo) : 0,
    };
  });
  const todoValido = calc.every((c) => c.valido);
  const venta = sumarGs(calc.map((c) => c.venta));
  const costo = sumarGs(calc.map((c) => c.costoTotal));
  const faltanCostos = calc.filter((c) => c.costo === null).length;
  const g = ganancia(venta, costo);

  const datos = JSON.stringify({
    cliente_id: pedido.cliente_id,
    fecha_entrega: pedido.fecha_entrega,
    envio: pedido.envio,
    notas: pedido.notas ?? "",
    renglones: lineas.map((l, i) => ({
      id: l.r.id,
      producto_id: l.r.producto_id,
      cantidad: calc[i]!.cantidad ?? l.cantidad,
      precio_unitario: calc[i]!.precio ?? -1,
      costo_unitario: calc[i]!.costo,
    })),
  });

  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="datos" value={datos} />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
        <span>
          Margen {String(margen).replace(".", ",")} % · redondeo{" "}
          {redondeo === 1 ? "sin redondear" : formatearGs(redondeo)}
        </span>
        <span className="flex gap-3">
          <button type="button" onClick={aplicarATodo} className="font-medium underline">
            Aplicar margen a todo
          </button>
          <Link href="/ajustes" className="underline">
            Cambiar
          </Link>
        </span>
      </div>

      <ul className="space-y-3">
        {lineas.map((l, i) => (
          <li key={l.r.id} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-stone-200">
            <p className="font-medium">
              {l.r.descripcion} <span className="text-sm text-stone-500">({l.r.unidad})</span>
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-stone-600">
              <label>
                Cantidad
                <input
                  inputMode="decimal"
                  value={l.cantidad}
                  onChange={(e) => cambiar(i, { cantidad: e.target.value })}
                  className={campo}
                  aria-invalid={calc[i]!.cantidad === null}
                />
              </label>
              <label>
                Costo Juanca
                <input
                  inputMode="numeric"
                  value={l.costo}
                  placeholder="—"
                  onChange={(e) => cambiar(i, { costo: e.target.value })}
                  className={campo}
                />
              </label>
              <label>
                Precio venta
                <input
                  inputMode="numeric"
                  value={l.precio}
                  onChange={(e) => cambiar(i, { precio: e.target.value, precioTocado: true })}
                  className={campo}
                  aria-invalid={calc[i]!.precio === null}
                />
              </label>
            </div>
            <p className="mt-2 flex justify-between text-sm tabular-nums">
              <span className="text-stone-500">
                {calc[i]!.costo !== null
                  ? `Costo ${formatearGs(calc[i]!.costoTotal)}`
                  : "Sin costo"}
                {l.r.precio_unitario !== calc[i]!.precio && calc[i]!.precio !== null
                  ? ` · estimado era ${formatearGs(l.r.precio_unitario)}`
                  : ""}
              </span>
              <span className="font-medium">{formatearGs(calc[i]!.venta)}</span>
            </p>
          </li>
        ))}
      </ul>

      <div className="space-y-1 rounded-xl bg-white p-4 text-sm shadow-sm ring-1 ring-stone-200 tabular-nums">
        <p className="flex justify-between">
          <span>Productos</span>
          <span>{formatearGs(venta)}</span>
        </p>
        {pedido.envio > 0 ? (
          <p className="flex justify-between">
            <span>Envío</span>
            <span>{formatearGs(pedido.envio)}</span>
          </p>
        ) : null}
        <p className="flex justify-between text-lg font-semibold text-marca-800">
          <span>Total al cliente</span>
          <span>{formatearGs(sumarGs([venta, pedido.envio]))}</span>
        </p>
        <p className="flex justify-between pt-2 text-stone-600">
          <span>Costo Juanca</span>
          <span>{formatearGs(costo)}</span>
        </p>
        <p className="flex justify-between font-medium">
          <span>Ganancia en productos</span>
          <span className={g.monto < 0 ? "text-red-700" : "text-marca-800"}>
            {formatearGs(g.monto)}
            {g.porcentaje !== null ? ` (${String(g.porcentaje).replace(".", ",")} %)` : ""}
          </span>
        </p>
        {faltanCostos > 0 ? (
          <p className="pt-1 text-amber-800">
            Falta el costo de {faltanCostos} producto{faltanCostos > 1 ? "s" : ""}: la ganancia no
            está completa.
          </p>
        ) : null}
      </div>

      {estado.error ? <p className="text-sm text-red-700">{estado.error}</p> : null}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={enviando || !todoValido}
          className="flex-1 rounded-lg bg-marca-700 px-4 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-60"
        >
          {enviando ? "Guardando…" : "Guardar costos y precios"}
        </button>
        <Link href={volver} className="px-4 py-3 text-center">
          Cancelar
        </Link>
      </div>
      {!todoValido ? (
        <p className="text-sm text-red-700">Revisá las cantidades y precios marcados.</p>
      ) : null}
    </form>
  );
}
