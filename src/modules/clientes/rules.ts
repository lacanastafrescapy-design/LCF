/** Reglas puras de clientes: sin base de datos ni red. */

export const TIPOS_CLIENTE = {
  particular: "Particular / casa",
  empresa: "Empresa",
  petra: "Grupo Petra",
  gastronomia: "Gastronomía",
  otro: "Otro",
} as const;

/** Grupos para ordenar la lista de clientes. */
export const GRUPOS_CLIENTE = [
  ["empresa", "Empresas"],
  ["particular", "Particulares y casas"],
  ["petra", "Grupo Petra"],
  ["gastronomia", "Gastronomía"],
  ["otro", "Otros"],
] as const;

/** El Grupo Petra no paga envío. */
export function pagaEnvio(tipo: string): boolean {
  return tipo !== "petra";
}

export type TipoCliente = keyof typeof TIPOS_CLIENTE;

/** 1 = lunes … 7 = domingo. */
export const DIAS = [
  [1, "Lunes"],
  [2, "Martes"],
  [3, "Miércoles"],
  [4, "Jueves"],
  [5, "Viernes"],
  [6, "Sábado"],
  [7, "Domingo"],
] as const;

/** [1, 3] → "Lunes y Miércoles"; [] → "Cualquier día". */
export function mostrarDias(dias: readonly number[]): string {
  const nombres = DIAS.filter(([n]) => dias.includes(n)).map(([, t]) => t);
  if (nombres.length === 0) return "Cualquier día";
  if (nombres.length === 1) return nombres[0]!;
  return `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`;
}

/**
 * Normaliza un celular de Paraguay al formato que usa WhatsApp: 5959XXXXXXXX.
 * Acepta "0981 123 456", "981123456", "+595 981 123-456", "595981123456".
 * Devuelve null si no parece un número de Paraguay.
 */
export function normalizarTelefono(texto: string): string | null {
  const digitos = texto.replace(/\D/g, "");
  if (digitos === "") return null;
  let nacional: string;
  if (digitos.startsWith("595")) nacional = digitos.slice(3);
  else if (digitos.startsWith("0")) nacional = digitos.slice(1);
  else nacional = digitos;
  if (nacional.startsWith("0")) nacional = nacional.slice(1);
  if (!/^[1-9]\d{7,9}$/.test(nacional)) return null;
  return `595${nacional}`;
}

/** Muestra 595981123456 como "0981 123 456". */
export function mostrarTelefono(telefono: string): string {
  const nacional = `0${telefono.slice(3)}`;
  return nacional.length === 10
    ? `${nacional.slice(0, 4)} ${nacional.slice(4, 7)} ${nacional.slice(7)}`
    : nacional;
}

/** Enlace para abrir el chat de WhatsApp con un mensaje ya escrito. Gratis: no usa la API. */
export function enlaceWhatsApp(telefono: string, mensaje?: string): string {
  const base = `https://wa.me/${telefono}`;
  return mensaje ? `${base}?text=${encodeURIComponent(mensaje)}` : base;
}

/** Saludo sugerido usando el primer nombre. */
export function mensajeSaludo(nombre: string): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? "";
  return `¡Hola ${primero}! 👋 Te escribimos de *La Canasta Fresca* 🧺🥬`;
}

/**
 * Abre WhatsApp *Business* en Android (paquete com.whatsapp.w4b). Si no está instalado,
 * el navegador vuelve al enlace común de wa.me.
 */
export function enlaceWhatsAppBusinessAndroid(telefono: string, mensaje?: string): string {
  const texto = mensaje ? `&text=${encodeURIComponent(mensaje)}` : "";
  const respaldo = encodeURIComponent(enlaceWhatsApp(telefono, mensaje));
  return `intent://send/?phone=${telefono}${texto}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=${respaldo};end`;
}

/**
 * RUC o CI: solo números, con dígito verificador opcional ("1234567" o "80012345-6").
 * Devuelve null si no tiene ese formato.
 */
export function normalizarDocumento(texto: string): string | null {
  const limpio = texto.replace(/[.\s]/g, "");
  return /^\d{3,10}(-\d)?$/.test(limpio) ? limpio : null;
}
