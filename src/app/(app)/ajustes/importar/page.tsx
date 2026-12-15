import type { Metadata } from "next";
import Link from "next/link";
import { permisosActuales } from "@/lib/sesion";
import { ImportarPlanilla } from "@/modules/importacion/components/ImportarPlanilla";

export const metadata: Metadata = { title: "Importar planilla" };

export default async function PaginaImportar() {
  const permisos = await permisosActuales();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <Link href="/ajustes" className="text-sm font-medium text-marca-700 hover:underline">
          ← Ajustes
        </Link>
        <h1 className="mt-1 text-3xl">Importar la planilla</h1>
        <p className="text-sm text-stone-600">
          Pasa a la app los clientes, productos y precios, pedidos, cobros y gastos de &quot;Gestión
          2027&quot;. Primero te muestra qué entra; nada se guarda hasta que confirmes. Subir el
          mismo archivo dos veces no duplica nada.
        </p>
      </div>
      {permisos.has("datos.importar") ? (
        <ImportarPlanilla />
      ) : (
        <p className="rounded-2xl bg-white p-4 text-sm text-stone-600 ring-1 ring-stone-200">
          Solo el dueño o el socio pueden importar la planilla.
        </p>
      )}
    </div>
  );
}
