/** Reglas de facturas guardadas (emitidas en el sistema gratuito de la DNIT). */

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

/**
 * Nombre del PDF como pidió el dueño: "DD.MM NOMBRE.pdf", con la fecha de la factura y el
 * nombre a quien se emitió (como salió en la factura). Ej.: "08.12 COME CONMIGO.pdf".
 */
export function nombreArchivoFactura(fechaFactura: string, receptor: string): string {
  const nombre = receptor
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();
  const [, mes, dia] = fechaFactura.split("-");
  if (!dia || !mes) throw new Error(`Fecha inválida: ${fechaFactura}`);
  return `${dia}.${mes} ${nombre}.pdf`;
}

/** Dígito verificador del RUC paraguayo (módulo 11, pesos 2 a 11 desde la derecha). */
export function digitoVerificadorRuc(base: string): number {
  let suma = 0;
  let peso = 2;
  for (const c of [...base].reverse()) {
    suma += Number(c) * peso;
    peso = peso === 11 ? 2 : peso + 1;
  }
  const resto = suma % 11;
  return resto > 1 ? 11 - resto : 0;
}

/** "1849348-3" o "1849348" → { ruc: "1849348", dv: "3" }. Null si no es un RUC válido. */
export function separarRuc(documento: string | null): { ruc: string; dv: string } | null {
  if (!documento) return null;
  const limpio = documento.replace(/[\s.]/g, "");
  const m = /^(\d{3,8})(?:-(\d))?$/.exec(limpio);
  if (!m) return null;
  const ruc = m[1]!;
  const esperado = String(digitoVerificadorRuc(ruc));
  if (m[2] !== undefined && m[2] !== esperado) return null;
  return { ruc, dv: esperado };
}

export const CONCEPTO_SIN_DETALLE = "Venta de Frutas y Verduras";

export type ItemEkuatia = { descripcion: string; cantidad: number; precio: number; iva: 5 | 10 };

/**
 * Renglones para e-Kuatia'i. Verduras y frutas al 5 %, envío al 10 %.
 * Sin detalle: una sola línea "Venta de Frutas y Verduras" por el total, al 5 %.
 */
export function itemsFactura(
  pedido: {
    total: number;
    envio: number;
    renglones: { descripcion: string; unidad: string; cantidad: number; precio_unitario: number }[];
  },
  detallada: boolean,
): ItemEkuatia[] {
  if (!detallada || pedido.renglones.length === 0) {
    return [{ descripcion: CONCEPTO_SIN_DETALLE, cantidad: 1, precio: pedido.total, iva: 5 }];
  }
  const items: ItemEkuatia[] = pedido.renglones.map((r) => ({
    descripcion: r.unidad ? `${r.descripcion} (${r.unidad})` : r.descripcion,
    cantidad: r.cantidad,
    precio: r.precio_unitario,
    iva: 5,
  }));
  if (pedido.envio > 0)
    items.push({ descripcion: "Delivery", cantidad: 1, precio: pedido.envio, iva: 10 });
  return items;
}

/** Total que va a dar e-Kuatia'i con esos renglones (para avisar si no coincide). */
export function totalItems(items: ItemEkuatia[]): number {
  return items.reduce((s, i) => s + Math.round(i.cantidad * i.precio), 0);
}
