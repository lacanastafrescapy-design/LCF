/** Cálculos del Inicio. Puros: reciben datos ya leídos. */
import { sumarGs } from "@/lib/dinero";

export const DIAS_SIN_PEDIDO = 7;

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export { sumarDias };

/** Lunes de la semana de `hoy` (semana de lunes a domingo). */
export function inicioSemana(hoy: string): string {
  const dia = new Date(`${hoy}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(hoy, dia === 0 ? -6 : 1 - dia);
}

export function inicioMes(hoy: string): string {
  return `${hoy.slice(0, 7)}-01`;
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86_400_000,
  );
}

export type Actividad = {
  id: string;
  nombre: string;
  telefono: string | null;
  zona: string | null;
  ultimo_pedido: string | null;
  cantidad_pedidos: number;
};

/**
 * Clientes a los que conviene escribir: los que pidieron alguna vez y hace más de `dias` días
 * que no piden, primero los más antiguos. Excluye a quien ya tiene un pedido por entregar.
 */
export function clientesParaEscribir(
  lista: readonly Actividad[],
  hoy: string,
  dias = DIAS_SIN_PEDIDO,
  limite = 8,
) {
  const limiteFecha = sumarDias(hoy, -dias);
  return lista
    .filter((c) => c.ultimo_pedido !== null && c.ultimo_pedido <= limiteFecha)
    .map((c) => ({ ...c, dias: diasEntre(c.ultimo_pedido!, hoy) }))
    .sort((a, b) => b.dias - a.dias)
    .slice(0, limite);
}

export type VentaEntregada = {
  fecha_entrega: string;
  total: number;
  /** Para la ganancia: venta de productos (sin envío) y costo del proveedor. */
  subtotal?: number;
  costo?: number;
  costo_completo?: boolean;
};

/** Ganancia en productos de los pedidos con costo completo, desde una fecha. */
export function resumenGanancia(pedidos: readonly VentaEntregada[], desde: string) {
  const del = pedidos.filter((p) => p.fecha_entrega >= desde);
  const conCosto = del.filter((p) => p.costo_completo);
  return {
    ganancia: sumarGs(conCosto.map((p) => (p.subtotal ?? 0) - (p.costo ?? 0))),
    sinCosto: del.length - conCosto.length,
  };
}

/** Total, cantidad y ticket promedio de los pedidos cerrados desde una fecha. */
export function resumenVentas(pedidos: readonly VentaEntregada[], desde: string) {
  const del = pedidos.filter((p) => p.fecha_entrega >= desde);
  const total = sumarGs(del.map((p) => p.total));
  return {
    total,
    cantidad: del.length,
    promedio: del.length ? Math.round(total / del.length) : 0,
  };
}

export type RenglonVendido = { descripcion: string; subtotal: number };

/** Productos que más facturaron (por monto). */
export function masVendidos(renglones: readonly RenglonVendido[], limite = 5) {
  const porProducto = new Map<string, number>();
  for (const r of renglones) {
    porProducto.set(r.descripcion, (porProducto.get(r.descripcion) ?? 0) + r.subtotal);
  }
  return [...porProducto.entries()]
    .map(([descripcion, total]) => ({ descripcion, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limite);
}
