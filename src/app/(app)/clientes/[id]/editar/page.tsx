import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { permisosActuales } from "@/lib/sesion";
import { editarCliente } from "@/modules/clientes/actions";
import { obtenerCliente } from "@/modules/clientes/queries";
import { FormularioCliente } from "@/modules/clientes/components/FormularioCliente";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function PaginaEditarCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await permisosActuales()).has("clientes.editar")) redirect(`/clientes/${id}`);
  const cliente = await obtenerCliente(id);
  if (!cliente) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Editar {cliente.nombre}</h1>
      <FormularioCliente
        accion={editarCliente.bind(null, id)}
        cliente={cliente}
        volver={`/clientes/${id}`}
      />
    </div>
  );
}
