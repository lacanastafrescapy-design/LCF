// Leer la foto de un pedido con la IA gratuita de Cloudflare (Workers AI).
// La foto no se guarda: solo se pasa a texto, que la persona revisa y corrige.

export const MODELO_FOTO = "@cf/meta/llama-4-scout-17b-16e-instruct";
export const TOPE_FOTO = 5_000_000;

export const INSTRUCCION_FOTO = [
  "Sos un transcriptor. La imagen es un pedido de frutas y verduras de Paraguay",
  "(una lista escrita a mano, una captura de WhatsApp o una nota).",
  "Copiá el texto tal como está, un producto por renglón, con su cantidad y unidad.",
  "Si arriba dice el nombre del cliente o 'Pedido 01 Nombre', ponelo en el primer renglón.",
  "No traduzcas, no agregues precios, no expliques nada, no uses viñetas ni markdown.",
  "Si una palabra no se entiende, escribí lo que más se parezca seguido de (?).",
].join(" ");

/** Limpia lo que devuelve el modelo: saca bloques de código, viñetas y frases de cortesía. */
export function limpiarTranscripcion(texto: string): string {
  const renglones = texto
    .replace(/```[a-z]*\n?/gi, "")
    .split(/\r?\n/)
    .map((r) => r.replace(/^\s*(?:[-*•·]|\d+[.)](?=\s+\D))\s+/, "").trim())
    .filter(Boolean);
  while (
    renglones.length &&
    /^(aqu[ií]|este es|esta es|el texto|transcripci[oó]n)(?=[\s:]).*:$/i.test(renglones[0]!)
  )
    renglones.shift();
  return renglones.join("\n");
}

/** Saca el texto de la respuesta de Workers AI, venga en el formato que venga. */
export function textoDeRespuesta(respuesta: unknown): string {
  if (typeof respuesta === "string") return respuesta;
  if (respuesta && typeof respuesta === "object") {
    const r = respuesta as Record<string, unknown>;
    if (typeof r.response === "string") return r.response;
    const opcion = (r.choices as { message?: { content?: unknown } }[] | undefined)?.[0];
    if (typeof opcion?.message?.content === "string") return opcion.message.content;
  }
  return "";
}
