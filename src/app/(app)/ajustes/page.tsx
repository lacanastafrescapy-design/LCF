import type { Metadata } from "next";
import Link from "next/link";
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
      {permisos.has("datos.importar") ? (
        <Link
          href="/ajustes/importar"
          className="flex items-center justify-between gap-3 rounded-2xl bg-citrico-100 px-4 py-3 ring-1 ring-citrico-500/40 hover:ring-marca-600"
        >
          <span>
            <span className="block font-semibold">📥 Importar la planilla Gestión 2027</span>
            <span className="block text-sm text-stone-600">
              Clientes, precios, pedidos, cobros y gastos, sin duplicar.
            </span>
          </span>
          <span className="shrink-0 text-sm font-semibold text-marca-700">Abrir →</span>
        </Link>
      ) : null}
      <FormularioAjustes ajustes={ajustes} puedeEditar={permisos.has("ajustes.editar")} />
    </div>
  );
}
