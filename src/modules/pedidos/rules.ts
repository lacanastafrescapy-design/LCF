/** Reglas puras de pedidos. */
import { formatearGs, subtotalRenglon, sumarGs } from "@/lib/dinero";
import { formatearFechaConDia } from "@/lib/fechas";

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

/**
 * Mensaje del pedido para WhatsApp: prolijo, con negritas (*así*) y emojis.
 * Con datos de transferencia es el "detalle" final; sin ellos, la confirmación del pedido.
 */
export function resumenParaCliente(
  nombre: string,
  p: PedidoResumen,
  datosTransferencia?: string | null,
  opciones: { sinCostoEnvio?: boolean } = {},
): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? "";
  const esDetalle = Boolean(datosTransferencia?.trim());
  const lineas = p.renglones.map((r) => {
    const precio = r.precio_unitario !== undefined ? ` x ${formatearGs(r.precio_unitario)}` : "";
    return `▫️ ${r.descripcion} · ${mostrarCantidad(r.cantidad)} ${r.unidad}${precio} = *${formatearGs(r.subtotal)}*`;
  });
  const envio =
    p.envio > 0
      ? `🚚 Envío: ${formatearGs(p.envio)}`
      : opciones.sinCostoEnvio
        ? "🚚 Envío: *sin costo* 🎁"
        : null;
  return [
    "🧺 *La Canasta Fresca*",
    "",
    esDetalle
      ? `¡Hola ${primero}! 😊 Te pasamos el detalle de tu pedido.`
      : `¡Hola ${primero}! 😊 Recibimos tu pedido, ¡gracias!`,
    "",
    `📦 *Pedido ${p.numero}*`,
    `📅 Entrega: ${formatearFechaConDia(p.fecha_entrega)}`,
    "",
    "🥬 *Productos*",
    ...lineas,
    envio ? "" : null,
    envio,
    "",
    `💰 *Total: ${formatearGs(p.total)}*`,
    esDetalle ? "" : null,
    esDetalle ? "🏦 *Datos para transferir*" : null,
    esDetalle ? datosTransferencia!.trim() : null,
    esDetalle ? "" : null,
    esDetalle ? "📲 Cuando transfieras, mandanos el comprobante por acá." : null,
    "",
    "¡Gracias por elegirnos! 💚",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

export type PedidoParaLista = {
  cliente: string;
  envio: number;
  total: number;
  renglones: { descripcion: string; unidad: string; cantidad: number; subtotal: number }[];
};

/**
 * Lista de los pedidos del día, uno debajo del otro, como la arma Felipe en WhatsApp:
 * "Cliente: X", un renglón por producto con su precio y el TOTAL.
 */
export function listaDelDia(pedidos: readonly PedidoParaLista[]): string {
  return pedidos
    .map((p) =>
      [
        `Cliente: ${p.cliente.trim()}`,
        "",
        ...p.renglones.map(
          (r) =>
            `* ${r.descripcion} ${mostrarCantidad(r.cantidad)} ${r.unidad} — ${formatearGs(r.subtotal).replace("Gs. ", "")}`,
        ),
        ...(p.envio > 0 ? [`* Envío — ${formatearGs(p.envio).replace("Gs. ", "")}`] : []),
        "",
        `TOTAL: ${formatearGs(p.total)}`,
      ].join("\n"),
    )
    .join("\n\n");
}

export type PedidoParaResultado = {
  subtotal: number;
  envio: number;
  costo: number;
  costo_completo: boolean;
  cerrado_en: string | null;
};

/**
 * Resultado de una entrega (como el reparto de los martes): venta de productos menos
 * costo de Juanca, y la mitad para cada uno. Solo cuenta pedidos con precios cerrados.
 */
export function resultadoDelDia(pedidos: readonly PedidoParaResultado[]) {
  const cerrados = pedidos.filter((p) => p.cerrado_en !== null);
  const venta = sumarGs(cerrados.map((p) => p.subtotal));
  const costo = sumarGs(cerrados.map((p) => p.costo));
  const ganancia = venta - costo;
  return {
    venta,
    costo,
    ganancia,
    mitad: Math.round(ganancia / 2),
    envios: sumarGs(cerrados.map((p) => p.envio)),
    cerrados: cerrados.length,
    sinCerrar: pedidos.length - cerrados.length,
    sinCosto: cerrados.filter((p) => !p.costo_completo).length,
  };
}

/** Mensaje en el formato que usa el dueño para el resultado del día. */
export function mensajeResultado(fecha: string, r: ReturnType<typeof resultadoDelDia>): string {
  const [, m, d] = fecha.split("-");
  const sinGs = (n: number) => formatearGs(n).replace("Gs. ", "");
  return [
    `RESULTADO PEDIDOS – ${Number(d)}/${Number(m)}`,
    "",
    `Venta: ${formatearGs(r.venta)}`,
    `Costo: ${formatearGs(r.costo)}`,
    `GANANCIA: ${formatearGs(r.ganancia)}`,
    "",
    `${sinGs(r.ganancia)} / 2 : ${sinGs(r.mitad)} gs`,
  ].join("\n");
}
