import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { actualizarPedido } from "@/modules/pedidos/actions";
import { obtenerPedido, opcionesFormulario } from "@/modules/pedidos/queries";
import { FormularioPedido } from "@/modules/pedidos/components/FormularioPedido";

export const metadata: Metadata = { title: "Modificar pedido" };

export default async function PaginaEditarPedido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await permisosActuales()).has("pedidos.editar")) redirect(`/pedidos/${id}`);
  const [pedido, { clientes, productos }] = await Promise.all([
    obtenerPedido(id),
    opcionesFormulario(),
  ]);
  if (!pedido) notFound();
  if (pedido.estado === "anulado" || pedido.cerrado_en) redirect(`/pedidos/${id}`);
  if (pedido.estado === "entregado" && !(await permisosActuales()).has("pedidos.cerrar"))
    redirect(`/pedidos/${id}`);
  const hoy = hoyEnParaguay();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Modificar {pedido.numero}</h1>
      <FormularioPedido
        accion={actualizarPedido.bind(null, id)}
        clientes={clientes}
        productos={productos}
        hoy={pedido.fecha_entrega < hoy ? pedido.fecha_entrega : hoy}
        pedido={{
          cliente: {
            id: pedido.cliente.id,
            nombre: pedido.cliente.nombre,
            tipo: pedido.cliente.tipo,
            zona: pedido.cliente.zona,
          },
          fecha_entrega: pedido.fecha_entrega,
          envio: pedido.envio,
          notas: pedido.notas,
          renglones: pedido.renglones,
        }}
        volver={`/pedidos/${id}`}
      />
    </div>
  );
}
