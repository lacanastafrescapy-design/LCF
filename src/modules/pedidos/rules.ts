/** Reglas puras de pedidos. */
import { formatearGs, subtotalRenglon, sumarGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";

export const ESTADOS = {
  tomado: { nombre: "Tomado", clase: "bg-amber-100 text-amber-900" },
  confirmado: { nombre: "Confirmado", clase: "bg-sky-100 text-sky-900" },
  entregado: { nombre: "Entregado", clase: "bg-marca-100 text-marca-800" },
  anulado: { nombre: "Anulado", clase: "bg-stone-200 text-stone-600 line-through" },
} as const;

export type EstadoPedido = keyof typeof ESTADOS;

/** "2,5" o "2.5" → 2.5. Hasta 3 decimales (gramos). Null si no es una cantidad válida. */
export function interpretarCantidad(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(limpio)) return null;
  const valor = Number(limpio);
  return valor > 0 ? valor : null;
}

/** 2.5 → "2,5"; 3 → "3". */
export function mostrarCantidad(cantidad: number): string {
  return String(Number(cantidad.toFixed(3))).replace(".", ",");
}

export type RenglonCalculo = { cantidad: number; precio_unitario: number };

/** Mismo cálculo que la base: subtotal = cantidad × precio, redondeado al guaraní. */
export function calcularTotales(renglones: readonly RenglonCalculo[], envio: number) {
  const subtotales = renglones.map((r) => subtotalRenglon(r.cantidad, r.precio_unitario));
  const subtotal = sumarGs(subtotales);
  return { subtotales, subtotal, total: sumarGs([subtotal, envio]) };
}

/** Siguiente acción posible según el estado (para el botón principal). */
export function siguienteEstado(estado: EstadoPedido): "confirmado" | "entregado" | null {
  if (estado === "tomado") return "confirmado";
  if (estado === "confirmado") return "entregado";
  return null;
}

/**
 * Precio de venta sugerido: costo del proveedor + margen, redondeado hacia arriba al múltiplo
 * de `redondeo`. El margen va en porcentaje con hasta 2 decimales (25 = 25 %).
 * Todo en enteros para no perder guaraníes.
 */
export function aplicarMargen(costo: number, margenPorcentaje: number, redondeo: number): number {
  if (!Number.isSafeInteger(costo) || costo < 0) throw new Error(`Costo inválido: ${costo}`);
  if (!Number.isSafeInteger(redondeo) || redondeo < 1) throw new Error(`Redondeo inválido`);
  const centesimas = Math.round(margenPorcentaje * 100); // 25 % → 2500
  if (!Number.isFinite(centesimas) || centesimas < 0) throw new Error(`Margen inválido`);
  const conMargen = Math.ceil((costo * (10_000 + centesimas)) / 10_000);
  return Math.ceil(conMargen / redondeo) * redondeo;
}

/** Ganancia de productos (sin envío) y su porcentaje sobre el costo. */
export function ganancia(subtotalVenta: number, costo: number) {
  const monto = subtotalVenta - costo;
  return { monto, porcentaje: costo > 0 ? Math.round((monto * 1000) / costo) / 10 : null };
}

export type PedidoResumen = {
  numero: string;
  fecha_entrega: string;
  envio: number;
  total: number;
  renglones: {
    descripcion: string;
    unidad: string;
    cantidad: number;
    precio_unitario?: number;
    subtotal: number;
  }[];
};

/** Texto del pedido para mandar al cliente por WhatsApp. */
export function resumenParaCliente(
  nombre: string,
  p: PedidoResumen,
  datosTransferencia?: string | null,
): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? "";
  const lineas = p.renglones.map(
    (r) =>
      `• ${mostrarCantidad(r.cantidad)} ${r.unidad} ${r.descripcion}` +
      (r.precio_unitario !== undefined ? ` x ${formatearGs(r.precio_unitario)}` : "") +
      `: ${formatearGs(r.subtotal)}`,
  );
  return [
    `Hola ${primero}! Tu pedido ${p.numero} de La Canasta Fresca 🧺`,
    `Entrega: ${formatearFecha(p.fecha_entrega)}`,
    "",
    ...lineas,
    p.envio > 0 ? `• Envío: ${formatearGs(p.envio)}` : null,
    "",
    `Total: ${formatearGs(p.total)}`,
    datosTransferencia?.trim() ? "" : null,
    datosTransferencia?.trim() ? `Datos para transferir:\n${datosTransferencia.trim()}` : null,
    datosTransferencia?.trim()
      ? "\nCuando transfieras, mandame el comprobante por acá. ¡Gracias!"
      : null,
  ]
    .filter((l) => l !== null)
    .join("\n");
}
