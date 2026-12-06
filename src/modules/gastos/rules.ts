/** Reglas de egresos: gastos operativos, pagos a proveedores y retiros de socio. */
import { sumarGs } from "@/lib/dinero";

export const CATEGORIAS = {
  proveedor: { nombre: "Pago a proveedor", emoji: "🥬", operativo: false },
  combustible: { nombre: "Combustible", emoji: "⛽", operativo: true },
  envases: { nombre: "Bolsas y envases", emoji: "🛍️", operativo: true },
  colaboradores: { nombre: "Pago a colaboradores", emoji: "🤝", operativo: true },
  otros: { nombre: "Otros gastos", emoji: "🧾", operativo: true },
  retiro_socio: { nombre: "Retiro de socio", emoji: "👤", operativo: false },
} as const;
export type Categoria = keyof typeof CATEGORIAS;

export type EgresoResumen = { categoria: Categoria; monto: number; estado: string; fecha: string };

/** Totales por categoría y gastos operativos (los que restan del resultado). */
export function resumenEgresos(egresos: readonly EgresoResumen[], desde: string) {
  const vigentes = egresos.filter((e) => e.estado === "vigente" && e.fecha >= desde);
  const porCategoria = Object.fromEntries(
    (Object.keys(CATEGORIAS) as Categoria[]).map((c) => [
      c,
      sumarGs(vigentes.filter((e) => e.categoria === c).map((e) => e.monto)),
    ]),
  ) as Record<Categoria, number>;
  const operativos = sumarGs(
    (Object.keys(CATEGORIAS) as Categoria[])
      .filter((c) => CATEGORIAS[c].operativo)
      .map((c) => porCategoria[c]),
  );
  return { porCategoria, operativos };
}

/** Lo que falta pagar a proveedores: costo de los pedidos cerrados menos lo pagado. */
export function deudaProveedores(costoPedidos: number, pagado: number) {
  return costoPedidos - pagado;
}
