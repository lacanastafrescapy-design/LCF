/**
 * Dinero en guaraníes. Siempre enteros: el guaraní no usa decimales.
 * Nunca usar números con coma para montos.
 */

const formateador = new Intl.NumberFormat("es-PY", { maximumFractionDigits: 0 });

/** Formatea un monto en guaraníes: 1234567 -> "Gs. 1.234.567". */
export function formatearGs(monto: number): string {
  if (!Number.isSafeInteger(monto)) {
    throw new Error(`Monto inválido: ${monto}. Los montos en guaraníes deben ser enteros.`);
  }
  const signo = monto < 0 ? "-" : "";
  return `${signo}Gs. ${formateador.format(Math.abs(monto)).replace(/\s/g, ".")}`;
}

/**
 * Interpreta lo que una persona escribe como monto: "1.234.567", "Gs 1.234.567", "1234567".
 * Devuelve null si no es un monto entero válido.
 */
export function interpretarGs(texto: string): number | null {
  const limpio = texto
    .trim()
    .replace(/^gs\.?\s*/i, "")
    .replace(/\./g, "")
    .replace(/\s/g, "");
  if (!/^-?\d+$/.test(limpio)) return null;
  const valor = Number(limpio);
  return Number.isSafeInteger(valor) ? valor : null;
}

/** Suma montos enteros verificando que el resultado siga siendo exacto. */
export function sumarGs(montos: readonly number[]): number {
  let total = 0;
  for (const monto of montos) {
    if (!Number.isSafeInteger(monto)) throw new Error(`Monto inválido: ${monto}`);
    total += monto;
  }
  if (!Number.isSafeInteger(total)) throw new Error("La suma excede el rango seguro");
  return total;
}

/**
 * Subtotal de un renglón: cantidad (hasta 3 decimales, por ejemplo kilos) por precio unitario.
 * Se redondea al guaraní más cercano.
 */
export function subtotalRenglon(cantidad: number, precioUnitario: number): number {
  if (!Number.isFinite(cantidad) || cantidad < 0) throw new Error(`Cantidad inválida: ${cantidad}`);
  if (!Number.isSafeInteger(precioUnitario)) throw new Error(`Precio inválido: ${precioUnitario}`);
  const milesimas = Math.round(cantidad * 1000);
  return Math.round((milesimas * precioUnitario) / 1000);
}
