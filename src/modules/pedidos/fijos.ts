/** Pedidos fijos de empresas (por presupuesto): reglas puras. */
import { diaSemana } from "@/modules/proveedores/rules";

/** Producto del catálogo que representa una entrega por presupuesto (sin detallar productos). */
export const PRODUCTO_PRESUPUESTO = {
  nombre: "Pedido por presupuesto",
  unidad: "unidad",
  categoria: "otros",
  precio: 0,
  notas: "Entregas fijas de empresas. El precio sale del presupuesto de cada cliente.",
} as const;

export const NOTA_PEDIDO_FIJO = "Pedido fijo por presupuesto.";

export type EmpresaFija = {
  id: string;
  nombre: string;
  presupuesto_fijo: number | null;
  dias_pedido: number[] | null;
  activo: boolean;
};

/** Empresas activas con presupuesto que reciben en esa fecha (según sus días). */
export function empresasDelDia<T extends EmpresaFija>(clientes: readonly T[], fecha: string): T[] {
  const dia = diaSemana(fecha);
  return clientes
    .filter(
      (c) =>
        c.activo &&
        (c.presupuesto_fijo ?? 0) > 0 &&
        (c.dias_pedido ?? []).map(Number).includes(dia),
    )
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * Clave de idempotencia fija por cliente y fecha: tocar dos veces el botón (o dos personas a la
 * vez) no duplica el pedido. Devuelve un UUID armado con los primeros 16 bytes de un hash.
 */
export async function claveFija(clienteId: string, fecha: string): Promise<string> {
  const datos = new TextEncoder().encode(`pedido-fijo|${clienteId}|${fecha}`);
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", datos)).slice(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x50; // versión 5 (derivado de un nombre)
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
