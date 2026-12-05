import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearFechaConDia } from "@/lib/fechas";
import { mostrarCantidad } from "@/modules/pedidos/rules";
import { obtenerPedidoProveedor } from "@/modules/proveedores/queries";
import { consolidar, mensajeProveedor } from "@/modules/proveedores/rules";
import { EnlaceWhatsApp } from "@/components/EnlaceWhatsApp";

export const metadata: Metadata = { title: "Pedido al proveedor" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> };

export default async function PaginaPedidoProveedor({ params, searchParams }: Props) {
  const { id } = await params;
  const { nuevo } = await searchParams;
  const oc = await obtenerPedidoProveedor(id);
  if (!oc) notFound();
  const mensaje = mensajeProveedor(oc.proveedor.nombre, oc.fecha_entrega, oc.renglones);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/compras" className="text-sm text-stone-500 hover:underline">
        ← Compras
      </Link>
      {nuevo ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          Lista cerrada. Ahora mandásela a {oc.proveedor.nombre}.
        </p>
      ) : null}
      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-sm text-stone-500">{oc.numero}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{oc.proveedor.nombre}</h1>
        <p className="text-sm">Para el {formatearFechaConDia(oc.fecha_entrega)}</p>
        <ul className="mt-4 divide-y divide-stone-100 text-sm">
          {consolidar(oc.renglones).map((t) => (
            <li key={`${t.descripcion}|${t.unidad}`} className="flex justify-between py-1.5">
              <span>{t.descripcion}</span>
              <span className="font-medium tabular-nums">
                {mostrarCantidad(t.cantidad)} {t.unidad}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {oc.proveedor.telefono ? (
        <EnlaceWhatsApp
          telefono={oc.proveedor.telefono}
          mensaje={mensaje}
          className="flex items-center justify-center rounded-lg bg-[#25D366] px-4 py-3 font-medium text-white hover:brightness-95"
        >
          Enviar a {oc.proveedor.nombre} por WhatsApp
        </EnlaceWhatsApp>
      ) : (
        <p className="text-sm text-amber-800">El proveedor no tiene WhatsApp cargado.</p>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-marca-700">Ver el mensaje</summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-stone-50 p-3 font-sans">
          {mensaje}
        </pre>
      </details>
    </div>
  );
}
