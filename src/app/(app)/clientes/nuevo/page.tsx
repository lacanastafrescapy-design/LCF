import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { permisosActuales } from "@/lib/sesion";
import { crearCliente } from "@/modules/clientes/actions";
import { FormularioCliente } from "@/modules/clientes/components/FormularioCliente";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function PaginaNuevoCliente() {
  if (!(await permisosActuales()).has("clientes.crear")) redirect("/clientes");
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Nuevo cliente</h1>
      {/* La clave identifica este formulario: si se envía dos veces, se crea un solo cliente. */}
      <FormularioCliente accion={crearCliente} clave={randomUUID()} volver="/clientes" />
    </div>
  );
}
