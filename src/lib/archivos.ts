/** Archivos que se suben a Storage: fotos de comprobantes y PDF. Tope 5 MB. */
export const TIPOS_ARCHIVO = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;
export const TAMANIO_MAXIMO = 5 * 1024 * 1024;

/** Devuelve la extensión si el archivo sirve, o el mensaje de error. */
export function revisarArchivo(
  archivo: { type: string; size: number },
  soloPdf = false,
): { extension: string } | { error: string } {
  const extension = TIPOS_ARCHIVO[archivo.type as keyof typeof TIPOS_ARCHIVO];
  if (!extension || (soloPdf && extension !== "pdf")) {
    return {
      error: soloPdf
        ? "La factura tiene que ser un PDF."
        : "Tiene que ser una foto (JPG, PNG) o un PDF.",
    };
  }
  if (archivo.size > TAMANIO_MAXIMO) {
    return { error: "El archivo pesa más de 5 MB. Probá con una captura de pantalla." };
  }
  return { extension };
}
