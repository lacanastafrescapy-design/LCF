import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { horaEnParaguay, hoyEnParaguay } from "@/lib/fechas";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { proximaFechaReparto } from "@/modules/proveedores/rules";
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
  const [{ clientes, productos }, ajustes] = await Promise.all([
    opcionesFormulario(),
    obtenerAjustes(),
  ]);
  const hoy = hoyEnParaguay();
  const sugerida = proximaFechaReparto(
    hoy,
    horaEnParaguay(),
    ajustes.hora_corte,
    ajustes.dias_reparto,
  );
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Nuevo pedido</h1>
      <FormularioPedido
        accion={crearPedido}
        clave={randomUUID()}
        clientes={clientes}
        productos={productos}
        hoy={hoy}
        fechaSugerida={sugerida}
        clienteInicial={clientes.find((c) => c.id === cliente)}
        volver="/pedidos"
      />
    </div>
  );
}
