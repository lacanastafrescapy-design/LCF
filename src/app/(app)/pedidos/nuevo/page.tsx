import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { crearPedido } from "@/modules/pedidos/actions";
import { opcionesFormulario } from "@/modules/pedidos/queries";
import { FormularioPedido } from "@/modules/pedidos/components/FormularioPedido";

export const metadata: Metadata = { title: "Nuevo pedido" };

export default async function PaginaNuevoPedido({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string }>;
}) {
  if (!(await permisosActuales()).has("pedidos.crear")) redirect("/pedidos");
  const { cliente } = await searchParams;
  const { clientes, productos } = await opcionesFormulario();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Nuevo pedido</h1>
      <FormularioPedido
        accion={crearPedido}
        clave={randomUUID()}
        clientes={clientes}
        productos={productos}
        hoy={hoyEnParaguay()}
        clienteInicial={clientes.find((c) => c.id === cliente)}
        volver="/pedidos"
      />
    </div>
  );
}
