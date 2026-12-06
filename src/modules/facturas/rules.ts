/** Reglas de facturas guardadas (emitidas en el sistema gratuito de la DNIT). */
import { formatearFecha } from "@/lib/fechas";

/**
 * Número de factura en formato 001-001-0000123. Acepta lo que se escribe rápido:
 * "1-1-123", "001-001-123", "0010010000123".
 */
export function normalizarNumeroFactura(texto: string): string | null {
  const limpio = texto.trim().replace(/\s/g, "");
  let partes: string[];
  if (/^\d{13}$/.test(limpio)) {
    partes = [limpio.slice(0, 3), limpio.slice(3, 6), limpio.slice(6)];
  } else {
    partes = limpio.split(/[-.]/);
    if (partes.length !== 3 || partes.some((p) => !/^\d+$/.test(p))) return null;
  }
  const [est, punto, num] = partes as [string, string, string];
  if (est.length > 3 || punto.length > 3 || num.length > 7) return null;
  if (Number(num) === 0) return null;
  return `${est.padStart(3, "0")}-${punto.padStart(3, "0")}-${num.padStart(7, "0")}`;
}

/** Nombre del archivo como pidió el dueño: fecha del pedido + nombre del cliente. */
export function nombreArchivoFactura(fechaPedido: string, cliente: string): string {
  const nombre = cliente
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ");
  return `${formatearFecha(fechaPedido).replace(/\//g, "-")} ${nombre}.pdf`;
}
