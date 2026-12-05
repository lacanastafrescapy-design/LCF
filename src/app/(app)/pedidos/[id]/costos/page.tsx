import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { permisosActuales } from "@/lib/sesion";
import { actualizarPedido } from "@/modules/pedidos/actions";
import { obtenerPedido } from "@/modules/pedidos/queries";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { EditorCostos } from "@/modules/pedidos/components/EditorCostos";

export const metadata: Metadata = { title: "Costos y precios" };

export default async function PaginaCostos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await permisosActuales()).has("pedidos.editar")) redirect(`/pedidos/${id}`);
  const [pedido, ajustes] = await Promise.all([obtenerPedido(id), obtenerAjustes()]);
  if (!pedido) notFound();
  if (pedido.estado === "anulado" || pedido.cerrado_en) redirect(`/pedidos/${id}`);
  if (pedido.estado === "entregado" && !(await permisosActuales()).has("pedidos.cerrar"))
    redirect(`/pedidos/${id}`);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <p className="text-sm text-stone-500">{pedido.numero}</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Costos y precios · {pedido.cliente.nombre}
        </h1>
        <p className="text-sm text-stone-600">
          Cargá lo que te cobró Juanca por cada producto. El precio de venta se sugiere solo con tu
          margen, y lo podés cambiar.
        </p>
      </div>
      <EditorCostos
        accion={actualizarPedido.bind(null, id)}
        pedido={{
          cliente_id: pedido.cliente.id,
          fecha_entrega: pedido.fecha_entrega,
          envio: pedido.envio,
          notas: pedido.notas,
          renglones: pedido.renglones,
        }}
        margen={ajustes.margen_porcentaje}
        redondeo={ajustes.redondeo}
        volver={`/pedidos/${id}`}
      />
    </div>
  );
}
