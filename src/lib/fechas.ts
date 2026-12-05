/** Fechas de operación en horario de Paraguay. */

export const ZONA_HORARIA = "America/Asuncion";

/**
 * Fecha de inicio de operaciones de LCF OS. La base de datos guarda el valor oficial en
 * `configuracion`; esta constante se usa para validar formularios antes de enviarlos.
 */
export const FECHA_INICIO_OPERACIONES = "2026-12-01";

const formatoISO = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Fecha de hoy en Paraguay, formato YYYY-MM-DD. */
export function hoyEnParaguay(ahora: Date = new Date()): string {
  return formatoISO.format(ahora);
}

/** Verifica que el texto sea una fecha real con formato YYYY-MM-DD. */
export function esFechaISO(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

/** Una operación no puede tener fecha anterior al inicio de operaciones. */
export function esFechaOperacionValida(
  fecha: string,
  inicio: string = FECHA_INICIO_OPERACIONES,
): boolean {
  return esFechaISO(fecha) && fecha >= inicio;
}

/** Muestra una fecha YYYY-MM-DD como DD/MM/AAAA. */
export function formatearFecha(fecha: string): string {
  if (!esFechaISO(fecha)) throw new Error(`Fecha inválida: ${fecha}`);
  const [a, m, d] = fecha.split("-");
  return `${d}/${m}/${a}`;
}

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "2026-12-20" → "domingo 20/12". */
export function formatearFechaConDia(fecha: string): string {
  if (!esFechaISO(fecha)) throw new Error(`Fecha inválida: ${fecha}`);
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  const [, m, d] = fecha.split("-");
  return `${DIAS_SEMANA[dia]} ${d}/${m}`;
}

const formatoHora = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONA_HORARIA,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Hora actual en Paraguay, "HH:MM". */
export function horaEnParaguay(ahora: Date = new Date()): string {
  return formatoHora.format(ahora);
}
