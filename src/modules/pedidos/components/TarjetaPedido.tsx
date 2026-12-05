import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { ESTADOS } from "../rules";
import type { PedidoLista } from "../queries";

export function EtiquetaEstado({ estado }: { estado: keyof typeof ESTADOS }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTADOS[estado].clase}`}>
      {ESTADOS[estado].nombre}
    </span>
  );
}

export function ListaPedidos({ pedidos, vacio }: { pedidos: PedidoLista[]; vacio: string }) {
  if (pedidos.length === 0) {
    return (
      <p className="rounded-xl bg-white px-4 py-5 text-sm text-stone-500 ring-1 ring-stone-200">
        {vacio}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
      {pedidos.map((p) => (
        <li key={p.id}>
          <Link
            href={`/pedidos/${p.id}`}
            className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{p.cliente.nombre}</span>
              <span className="block truncate text-sm text-stone-500">
                {p.numero}
                {p.cliente.zona ? ` · ${p.cliente.zona}` : ""}
              </span>
            </span>
            <span className="text-right">
              <span className="block font-medium tabular-nums">{formatearGs(p.total)}</span>
              <EtiquetaEstado estado={p.estado} />
              {p.cerrado_en ? <span title="Precios cerrados"> 🔒</span> : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
