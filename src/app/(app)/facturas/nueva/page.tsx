import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { formatearGs } from "@/lib/dinero";
import { hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { obtenerCliente } from "@/modules/clientes/queries";
import { obtenerPedido } from "@/modules/pedidos/queries";
import { registrarFactura } from "@/modules/facturas/actions";
import { FormularioFactura } from "@/modules/facturas/components/FormularioFactura";

export const metadata: Metadata = { title: "Guardar factura" };

type Props = { searchParams: Promise<{ pedido?: string; cliente?: string }> };

export default async function PaginaNuevaFactura({ searchParams }: Props) {
  const { pedido: pedidoId, cliente: clienteId } = await searchParams;
  const permisos = await permisosActuales();
  if (!permisos.has("facturas.registrar")) {
    return <p className="text-sm text-stone-600">No tenés permiso para guardar facturas.</p>;
  }
  const pedido = pedidoId ? await obtenerPedido(pedidoId) : null;
  const cliente = await obtenerCliente(pedido?.cliente.id ?? clienteId ?? "");
  if (!cliente) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-stone-600">
          Elegí el pedido desde{" "}
          <Link href="/facturas" className="underline">
            Facturas
          </Link>{" "}
          o desde la ficha del pedido.
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/facturas" className="text-sm text-stone-500 hover:underline">
        ← Facturas
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Guardar factura</h1>
      <FormularioFactura
        accion={registrarFactura}
        clave={randomUUID()}
        inicial={{
          cliente: {
            id: cliente.id,
            nombre: cliente.nombre,
            documento: cliente.documento,
            razon_social: cliente.razon_social,
            requiere_factura: cliente.requiere_factura,
          },
          pedido: pedido ? { id: pedido.id, numero: pedido.numero } : null,
          monto: pedido ? formatearGs(pedido.total).replace("Gs. ", "") : "",
          fecha: hoyEnParaguay(),
        }}
      />
    </div>
  );
}
