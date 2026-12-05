import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { permisosActuales } from "@/lib/sesion";
import { crearProducto } from "@/modules/productos/actions";
import { FormularioProducto } from "@/modules/productos/components/FormularioProducto";

export const metadata: Metadata = { title: "Nuevo producto" };

export default async function PaginaNuevoProducto() {
  if (!(await permisosActuales()).has("productos.crear")) redirect("/productos");
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Nuevo producto</h1>
      <FormularioProducto accion={crearProducto} clave={randomUUID()} volver="/productos" />
    </div>
  );
}
