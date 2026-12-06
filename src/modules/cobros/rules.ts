/** Reglas puras de cobros. Los saldos vienen calculados de la base; acá solo se interpretan. */
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";

export const MEDIOS = {
  transferencia: "Transferencia",
  efectivo: "Efectivo",
  otro: "Otro",
} as const;
export type Medio = keyof typeof MEDIOS;

export const TIPOS_COMPROBANTE = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;
export const TAMANIO_MAXIMO_COMPROBANTE = 5 * 1024 * 1024;

export type SituacionCobro =
  | { tipo: "al_dia" }
  | { tipo: "a_favor"; monto: number }
  | { tipo: "cobrar"; monto: number }
  | { tipo: "en_ciclo"; monto: number; entregas: number; ciclo: number };

/**
 * Qué hacer con un cliente según su saldo. Las empresas con ciclo (MIPAC cada 8
 * entregas) se cobran recién al completar el ciclo; el resto, cada pedido.
 */
export function situacionCobro(
  saldo: number,
  pedidosPendientes: number,
  entregasPorCiclo: number | null,
): SituacionCobro {
  if (saldo < 0) return { tipo: "a_favor", monto: -saldo };
  if (saldo === 0) return { tipo: "al_dia" };
  const ciclo = entregasPorCiclo ?? 1;
  if (ciclo > 1 && pedidosPendientes < ciclo) {
    return { tipo: "en_ciclo", monto: saldo, entregas: pedidosPendientes, ciclo };
  }
  return { tipo: "cobrar", monto: saldo };
}

export function textoSituacion(s: SituacionCobro): string {
  switch (s.tipo) {
    case "al_dia":
      return "Al día";
    case "a_favor":
      return `A favor: ${formatearGs(s.monto)}`;
    case "cobrar":
      return `Debe ${formatearGs(s.monto)}`;
    case "en_ciclo":
      return `${s.entregas} de ${s.ciclo} entregas · ${formatearGs(s.monto)}`;
  }
}

export type PedidoPendiente = { numero: string; fecha_entrega: string; pendiente: number };

/** Recordatorio amable de saldo por WhatsApp. */
export function mensajeRecordatorio(
  nombre: string,
  saldo: number,
  pedidos: readonly PedidoPendiente[],
  datosTransferencia: string | null,
): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? "";
  return [
    "🧺 *La Canasta Fresca*",
    "",
    `¡Hola ${primero}! 😊 Te paso el resumen de lo pendiente:`,
    "",
    ...pedidos.map(
      (p) =>
        `▫️ Pedido ${p.numero} (${formatearFecha(p.fecha_entrega)}): ${formatearGs(p.pendiente)}`,
    ),
    "",
    `💰 *Total pendiente: ${formatearGs(saldo)}*`,
    datosTransferencia?.trim() ? "" : null,
    datosTransferencia?.trim() ? "🏦 *Datos para transferir*" : null,
    datosTransferencia?.trim() || null,
    "",
    "📲 Cuando transfieras, mandanos el comprobante por acá. ¡Gracias! 💚",
  ]
    .filter((l) => l !== null)
    .join("\n");
}
