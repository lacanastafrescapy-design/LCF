/** Reglas puras de la pantalla Hoy (el día de trabajo, como en el CRM). */
import { sumarGs } from "@/lib/dinero";
import { esFechaISO } from "@/lib/fechas";
import { diaSemana } from "@/modules/proveedores/rules";
import { mostrarCantidad, type EstadoPedido } from "@/modules/pedidos/rules";

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "2026-12-17" → "Jueves 17 de diciembre". */
export function tituloDelDia(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  const dia = DIAS[d.getUTCDay()]!;
  return `${dia[0]!.toUpperCase()}${dia.slice(1)} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

export function moverDia(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** El día pedido en la dirección (?dia=AAAA-MM-DD) o hoy si no vino o no es una fecha. */
export function diaElegido(parametro: string | undefined, hoy: string): string {
  return parametro && esFechaISO(parametro) ? parametro : hoy;
}

/** "Hoy", "Mañana", "Ayer" o nada, para la etiqueta junto al título. */
export function relativoAHoy(fecha: string, hoy: string): string | null {
  if (fecha === hoy) return "Hoy";
  if (fecha === moverDia(hoy, 1)) return "Mañana";
  if (fecha === moverDia(hoy, -1)) return "Ayer";
  return null;
}

type RenglonCorto = { descripcion: string; unidad: string; cantidad: number };

/** "2 kg Banana · 3 Naranja · 1 Pera" (y "+ 4 más" si no entra). */
export function resumenRenglones(renglones: readonly RenglonCorto[], maximo = 4): string {
  const partes = renglones.slice(0, maximo).map((r) => {
    const cantidad = mostrarCantidad(r.cantidad);
    const unidad = r.unidad === "unidad" ? "" : ` ${r.unidad}`;
    return `${cantidad}${unidad} ${r.descripcion}`;
  });
  const resto = renglones.length - maximo;
  return resto > 0 ? `${partes.join(" · ")} · + ${resto} más` : partes.join(" · ");
}

type PedidoDelDia = { estado: EstadoPedido; total: number };

/** Números de la barra de arriba: cuántos pedidos, cuánto suman y cuántos faltan entregar. */
export function numerosDelDia(pedidos: readonly PedidoDelDia[]) {
  const vigentes = pedidos.filter((p) => p.estado !== "anulado");
  const entregados = vigentes.filter((p) => p.estado === "entregado");
  return {
    pedidos: vigentes.length,
    total: sumarGs(vigentes.map((p) => p.total)),
    entregados: entregados.length,
    porEntregar: vigentes.length - entregados.length,
  };
}

export type ClienteConDias = {
  id: string;
  nombre: string;
  zona: string | null;
  telefono: string | null;
  dias_pedido: number[] | null;
  activo: boolean;
};

/**
 * Clientes que reciben ese día de la semana (según sus días de pedido) y todavía no tienen
 * pedido para esa fecha. Es el "les toca hoy y no tienen pedido" del CRM.
 */
export function lesTocaSinPedido<T extends ClienteConDias>(
  clientes: readonly T[],
  fecha: string,
  conPedido: ReadonlySet<string>,
): T[] {
  const dia = diaSemana(fecha);
  return clientes
    .filter(
      (c) => c.activo && (c.dias_pedido ?? []).map(Number).includes(dia) && !conPedido.has(c.id),
    )
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** Orden de las tarjetas: primero lo que falta entregar, después lo entregado. */
export function ordenarParaElDia<T extends { estado: EstadoPedido; numero: string }>(
  pedidos: readonly T[],
): T[] {
  const peso = { tomado: 0, confirmado: 0, entregado: 1, anulado: 2 } as const;
  return [...pedidos].sort(
    (a, b) => peso[a.estado] - peso[b.estado] || a.numero.localeCompare(b.numero, "es"),
  );
}
