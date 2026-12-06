import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { formatearGs } from "@/lib/dinero";
import { hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { registrarEgreso } from "@/modules/gastos/actions";
import { proveedoresActivos } from "@/modules/gastos/queries";
import { CATEGORIAS, type Categoria } from "@/modules/gastos/rules";
import { FormularioEgreso } from "@/modules/gastos/components/FormularioEgreso";

export const metadata: Metadata = { title: "Registrar gasto" };

type Props = {
  searchParams: Promise<{ categoria?: string; proveedor?: string; monto?: string }>;
};

export default async function PaginaNuevoGasto({ searchParams }: Props) {
  const { categoria, proveedor, monto } = await searchParams;
  const permisos = await permisosActuales();
  if (!permisos.has("gastos.registrar")) {
    return <p className="text-sm text-stone-600">No tenés permiso para registrar gastos.</p>;
  }
  const proveedores = await proveedoresActivos();
  const inicial: Categoria =
    categoria && categoria in CATEGORIAS ? (categoria as Categoria) : "combustible";
  const montoNumero = monto && /^\d{1,13}$/.test(monto) ? Number(monto) : null;
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/gastos" className="text-sm text-stone-500 hover:underline">
        ← Gastos
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Registrar gasto o pago</h1>
      <FormularioEgreso
        accion={registrarEgreso}
        clave={randomUUID()}
        proveedores={proveedores}
        categoriaInicial={inicial}
        proveedorInicial={proveedor ?? ""}
        montoSugerido={montoNumero ? formatearGs(montoNumero).replace("Gs. ", "") : ""}
        hoy={hoyEnParaguay()}
      />
    </div>
  );
}
