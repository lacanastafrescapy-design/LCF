/** Reglas puras del pedido al proveedor y del corte diario. */
import { formatearFechaConDia } from "@/lib/fechas";
import { mostrarCantidad } from "@/modules/pedidos/rules";

/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
export function diaSemana(fecha: string): number {
  const d = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Próxima fecha de reparto para un pedido nuevo: desde mañana si todavía no pasó el corte,
 * desde pasado mañana si ya pasó; siempre en un día de reparto.
 */
export function proximaFechaReparto(
  hoy: string,
  horaActual: string, // "HH:MM" en Paraguay
  horaCorte: string,
  diasReparto: readonly number[],
): string {
  const dias = diasReparto.length ? diasReparto : [1, 2, 3, 4, 5, 6, 7];
  let fecha = sumarDias(hoy, horaActual < horaCorte ? 1 : 2);
  for (let i = 0; i < 7 && !dias.includes(diaSemana(fecha)); i++) fecha = sumarDias(fecha, 1);
  return fecha;
}

/** Minutos que faltan para el corte (negativo si ya pasó). */
export function minutosParaCorte(horaActual: string, horaCorte: string): number {
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return m(horaCorte) - m(horaActual);
}

export type RenglonParaProveedor = {
  cliente: string;
  descripcion: string;
  unidad: string;
  cantidad: number;
};

/** Suma por producto (y unidad), ordenado por nombre. Cantidades en milésimas para no perder. */
export function consolidar(renglones: readonly RenglonParaProveedor[]) {
  const mapa = new Map<string, { descripcion: string; unidad: string; milesimas: number }>();
  for (const r of renglones) {
    const clave = `${r.descripcion}|${r.unidad}`;
    const actual = mapa.get(clave) ?? {
      descripcion: r.descripcion,
      unidad: r.unidad,
      milesimas: 0,
    };
    actual.milesimas += Math.round(r.cantidad * 1000);
    mapa.set(clave, actual);
  }
  return [...mapa.values()]
    .map((v) => ({ descripcion: v.descripcion, unidad: v.unidad, cantidad: v.milesimas / 1000 }))
    .sort((a, b) => a.descripcion.localeCompare(b.descripcion, "es"));
}

/** Lo que lleva cada cliente, agrupado. */
export function porCliente(renglones: readonly RenglonParaProveedor[]) {
  const mapa = new Map<string, RenglonParaProveedor[]>();
  for (const r of renglones) mapa.set(r.cliente, [...(mapa.get(r.cliente) ?? []), r]);
  return [...mapa.entries()].map(([cliente, lista]) => ({ cliente, lista }));
}

/** Mensaje de WhatsApp para el proveedor. */
export function mensajeProveedor(
  proveedor: string,
  fechaEntrega: string,
  renglones: readonly RenglonParaProveedor[],
): string {
  const primero = proveedor.trim().split(/\s+/)[0] ?? "";
  const total = consolidar(renglones).map(
    (r) => `▫️ ${r.descripcion}: *${mostrarCantidad(r.cantidad)} ${r.unidad}*`,
  );
  const clientes = porCliente(renglones).map(
    ({ cliente, lista }) =>
      `👤 *${cliente}*\n` +
      lista
        .map((r) => `   • ${r.descripcion} ${mostrarCantidad(r.cantidad)} ${r.unidad}`)
        .join("\n"),
  );
  return [
    `¡Hola ${primero}! 👋 Te paso el pedido de *La Canasta Fresca* 🧺`,
    `📅 Para el ${formatearFechaConDia(fechaEntrega)}`,
    "",
    "🥬 *Total por producto*",
    ...total,
    "",
    "📦 *Armado por cliente*",
    ...clientes,
    "",
    "¡Gracias! 💚",
  ].join("\n");
}
