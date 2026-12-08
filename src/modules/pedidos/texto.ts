/**
 * Lee un pedido escrito como llega por WhatsApp ("3 zanahorias", "1/2 cebolla blanca",
 * "Banana 12 unid") y lo convierte en renglones del catálogo. No adivina: lo que no
 * está en el catálogo vuelve como producto nuevo (nombre y cantidad, sin precio) y lo
 * dudoso queda marcado.
 */

export type ProductoCatalogo = { id: string; nombre: string; unidad: string };

export type RenglonLeido = {
  producto: ProductoCatalogo;
  cantidad: number;
  linea: string;
  /** Coincidencia parcial o unidad convertida: conviene revisarlo. */
  dudoso: boolean;
};

/** Renglón que no está en el catálogo: se copia igual para ponerle el precio después. */
export type RenglonNuevo = { nombre: string; cantidad: number; unidad: string; linea: string };

export type PedidoLeido = {
  cliente: string | null;
  renglones: RenglonLeido[];
  nuevos: RenglonNuevo[];
  sinReconocer: string[];
};

const UNIDADES: Record<string, string> = {
  k: "kg",
  kg: "kg",
  kgs: "kg",
  kilo: "kg",
  kilos: "kg",
  un: "unidad",
  u: "unidad",
  und: "unidad",
  unid: "unidad",
  unids: "unidad",
  unidad: "unidad",
  unidades: "unidad",
  docena: "docena",
  docenas: "docena",
  doc: "docena",
  mazo: "mazo",
  mazos: "mazo",
  plancha: "plancha",
  planchas: "plancha",
  pl: "plancha",
  paquete: "paquete",
  paquetes: "paquete",
  paq: "paquete",
  caja: "caja",
  cajas: "caja",
  bolsa: "bolsa",
  bolsas: "bolsa",
  cacho: "cacho",
  cachos: "cacho",
};

const RELLENO = new Set([
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "para",
  "pero",
  "nomas",
  "nada",
  "mas",
  "y",
  "con",
  "por",
  "favor",
  "porfa",
  "x",
]);

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function variantes(palabra: string): string[] {
  const v = [palabra];
  if (palabra.endsWith("es") && palabra.length > 4) v.push(palabra.slice(0, -2));
  if (palabra.endsWith("s") && palabra.length > 3) v.push(palabra.slice(0, -1));
  return v;
}

function coinciden(a: string, b: string): boolean {
  const va = variantes(a);
  return variantes(b).some((x) => va.includes(x));
}

function palabras(texto: string): string[] {
  return normalizar(texto)
    .replace(/[^a-z0-9/,.½ ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function numero(token: string): number | null {
  if (token === "½" || token === "medio" || token === "media" || token === "mitad") return 0.5;
  if (/^\d+\/\d+$/.test(token)) {
    const [a, b] = token.split("/").map(Number);
    return b ? a! / b : null;
  }
  if (/^\d+([.,]\d+)?$/.test(token)) return Number(token.replace(",", "."));
  return null;
}

/** Saca cantidad y unidad de una línea; devuelve también las palabras que quedan. */
function cantidadYUnidad(tokens: string[]) {
  let cantidad: number | null = null;
  let unidad: string | null = null;
  const resto: string[] = [];
  for (const t of tokens) {
    // "3k", "2kg", "1,5kg"
    const pegado = /^(\d+(?:[.,]\d+)?)(k|kg|kgs|kilos?)$/.exec(t);
    if (pegado && cantidad === null) {
      cantidad = Number(pegado[1]!.replace(",", "."));
      unidad = "kg";
      continue;
    }
    const n = numero(t);
    if (n !== null && cantidad === null) {
      cantidad = n;
      continue;
    }
    if (UNIDADES[t] && unidad === null) {
      unidad = UNIDADES[t]!;
      continue;
    }
    if (t === "una" || t === "un" || t === "uno") {
      if (cantidad === null) cantidad = 1;
      continue;
    }
    if (n === null && !RELLENO.has(t)) resto.push(t);
  }
  // "una mitad": la mitad manda.
  if (tokens.includes("mitad") || tokens.includes("medio") || tokens.includes("media")) {
    cantidad = 0.5;
  }
  return { cantidad, unidad, resto };
}

function buscarProducto(resto: string[], catalogo: readonly ProductoCatalogo[]) {
  let mejor: { producto: ProductoCatalogo; completo: boolean; puntos: number } | null = null;
  for (const p of catalogo) {
    const delNombre = palabras(p.nombre).filter((w) => !RELLENO.has(w));
    if (delNombre.length === 0) continue;
    const acertadas = delNombre.filter((w) => resto.some((r) => coinciden(r, w))).length;
    if (acertadas === 0) continue;
    // La primera palabra del producto tiene que estar ("cebolla" en "cebolla blanca").
    if (!resto.some((r) => coinciden(r, delNombre[0]!))) continue;
    const completo = acertadas === delNombre.length;
    // Completo gana; entre completos, el nombre más largo (más específico).
    const puntos = (completo ? 100 : 0) + acertadas * 10 - (delNombre.length - acertadas);
    if (!mejor || puntos > mejor.puntos) mejor = { producto: p, completo, puntos };
  }
  return mejor;
}

function convertir(cantidad: number | null, unidad: string | null, unidadProducto: string) {
  const q = cantidad ?? 1;
  if (unidad === null || unidad === unidadProducto) {
    // "6 banana" con banana por docena: son 6 unidades.
    if (unidad === null && unidadProducto === "docena" && q >= 3 && Number.isInteger(q)) {
      return { cantidad: q / 12, convertido: true };
    }
    return { cantidad: q, convertido: false };
  }
  if (unidad === "unidad" && unidadProducto === "docena")
    return { cantidad: q / 12, convertido: true };
  if (unidad === "docena" && unidadProducto === "unidad")
    return { cantidad: q * 12, convertido: true };
  return { cantidad: q, convertido: true };
}

/** Nombre para un producto nuevo: las palabras de la línea tal como se escribieron. */
function nombreNuevo(linea: string, resto: string[]): string {
  // Del primer al último término que no es cantidad ni unidad ("Queso de cabra").
  const quedan = new Set(resto);
  const tokens = linea.split(/\s+/);
  const sirve = tokens.map((w) => palabras(w).some((p) => quedan.has(p)));
  const desde = sirve.indexOf(true);
  const hasta = sirve.lastIndexOf(true);
  if (desde < 0) return "";
  const nombre = tokens
    .slice(desde, hasta + 1)
    .join(" ")
    .replace(/[.,;:]+$/, "")
    .trim()
    .slice(0, 80);
  return nombre ? nombre[0]!.toUpperCase() + nombre.slice(1) : "";
}

const redondear = (n: number) => Math.round(n * 1000) / 1000;

export function leerPedido(texto: string, catalogo: readonly ProductoCatalogo[]): PedidoLeido {
  let cliente: string | null = null;
  const renglones: RenglonLeido[] = [];
  const nuevos: RenglonNuevo[] = [];
  const sinReconocer: string[] = [];

  for (const cruda of texto.split(/\r?\n/)) {
    // Quita la marca de hora de WhatsApp "[17:18, 30/11/2026] Nombre:" y viñetas.
    const linea = cruda
      .replace(/^\s*\[[^\]]*\]\s*[^:]*:\s*/, "")
      .replace(/^[\s\-*•·▫️◦]+/u, "")
      .trim();
    if (!linea) continue;
    const norm = normalizar(linea);

    const encabezado = /^ped\w*\s*(?:n[°º]?\s*)?\d+\s*[-:.]?\s*(.+)$/.exec(norm);
    const conCliente = /^cliente\s*:\s*(.+)$/.exec(norm);
    if (encabezado || conCliente) {
      const desde = linea.length - (encabezado ?? conCliente)![1]!.length;
      cliente = linea.slice(desde).trim();
      continue;
    }
    if (/^total\b/.test(norm)) continue;

    const { cantidad, unidad, resto } = cantidadYUnidad(palabras(linea));
    const hallado = resto.length > 0 ? buscarProducto(resto, catalogo) : null;
    if (!hallado) {
      const nombre = nombreNuevo(linea, resto);
      const q = redondear(cantidad ?? 1);
      if (nombre && q > 0) nuevos.push({ nombre, cantidad: q, unidad: unidad ?? "unidad", linea });
      else sinReconocer.push(linea);
      continue;
    }
    const c = convertir(cantidad, unidad, hallado.producto.unidad);
    const final = redondear(c.cantidad);
    if (!(final > 0)) {
      sinReconocer.push(linea);
      continue;
    }
    renglones.push({
      producto: hallado.producto,
      cantidad: final,
      linea,
      dudoso: !hallado.completo || c.convertido,
    });
  }
  return { cliente, renglones, nuevos, sinReconocer };
}

/** Cliente cuyo nombre comparte más palabras con el encabezado; null si no hay o empata. */
export function buscarCliente<T extends { nombre: string }>(
  nombre: string,
  clientes: readonly T[],
) {
  const buscadas = palabras(nombre).filter((w) => w.length > 1);
  let mejor: T | null = null;
  let mejores = 0;
  let empate = false;
  for (const c of clientes) {
    const del = palabras(c.nombre);
    const puntos = buscadas.filter((b) => del.some((d) => coinciden(b, d))).length;
    if (puntos > mejores) {
      mejor = c;
      mejores = puntos;
      empate = false;
    } else if (puntos === mejores && puntos > 0) {
      empate = true;
    }
  }
  return mejores > 0 && !empate ? mejor : null;
}
