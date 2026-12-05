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

export type PedidoResumen = {
  numero: string;
  fecha_entrega: string;
  envio: number;
  total: number;
  renglones: { descripcion: string; unidad: string; cantidad: number; subtotal: number }[];
};

/** Texto del pedido para mandar al cliente por WhatsApp. */
export function resumenParaCliente(nombre: string, p: PedidoResumen): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? "";
  const lineas = p.renglones.map(
    (r) =>
      `• ${mostrarCantidad(r.cantidad)} ${r.unidad} ${r.descripcion}: ${formatearGs(r.subtotal)}`,
  );
  return [
    `Hola ${primero}! Tu pedido ${p.numero} de La Canasta Fresca 🧺`,
    `Entrega: ${formatearFecha(p.fecha_entrega)}`,
    "",
    ...lineas,
    p.envio > 0 ? `• Envío: ${formatearGs(p.envio)}` : null,
    "",
    `Total: ${formatearGs(p.total)}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}
