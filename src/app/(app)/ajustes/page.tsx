import type { Metadata } from "next";
import { permisosActuales } from "@/lib/sesion";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { FormularioAjustes } from "@/modules/ajustes/components/FormularioAjustes";

export const metadata: Metadata = { title: "Ajustes" };

export default async function PaginaAjustes() {
  const [ajustes, permisos] = await Promise.all([obtenerAjustes(), permisosActuales()]);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ajustes</h1>
        <p className="text-sm text-stone-600">
          Cómo se calcula el precio de venta y qué recibe el cliente en el detalle.
        </p>
      </div>
      <FormularioAjustes ajustes={ajustes} puedeEditar={permisos.has("ajustes.editar")} />
    </div>
  );
}
