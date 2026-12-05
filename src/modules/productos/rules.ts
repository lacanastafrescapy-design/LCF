/** Reglas puras de productos. */

export const CATEGORIAS = {
  frutas: "Frutas",
  verduras: "Verduras",
  hortalizas: "Hortalizas y hojas",
  huevos: "Huevos",
  almacen: "Almacén",
  otros: "Otros",
} as const;

export const UNIDADES = {
  kg: { nombre: "Kilo", corto: "kg" },
  unidad: { nombre: "Unidad", corto: "u." },
  docena: { nombre: "Docena", corto: "doc." },
  caja: { nombre: "Caja", corto: "caja" },
  bolsa: { nombre: "Bolsa", corto: "bolsa" },
  mazo: { nombre: "Mazo", corto: "mazo" },
  plancha: { nombre: "Plancha", corto: "plancha" },
  paquete: { nombre: "Paquete", corto: "paq." },
  cacho: { nombre: "Cacho", corto: "cacho" },
} as const;

export type Categoria = keyof typeof CATEGORIAS;
export type Unidad = keyof typeof UNIDADES;

/** Diferencia de precio en porcentaje, redondeada (ej. de 8.000 a 8.500 → 6). */
export function variacionPorcentual(anterior: number, nuevo: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((nuevo - anterior) / anterior) * 100);
}

/** Agrupa una lista por categoría, en el orden del catálogo. */
export function agruparPorCategoria<T extends { categoria: Categoria }>(lista: readonly T[]) {
  return (Object.keys(CATEGORIAS) as Categoria[])
    .map((categoria) => ({ categoria, items: lista.filter((p) => p.categoria === categoria) }))
    .filter((g) => g.items.length > 0);
}
