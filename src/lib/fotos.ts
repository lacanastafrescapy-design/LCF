/** Achica una foto en el navegador (máx. 1600 px, JPG) para que suba rápido y ocupe poco. */
export async function achicarFoto(archivo: File): Promise<File> {
  if (!archivo.type.startsWith("image/") || archivo.size < 400_000) return archivo;
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext("2d")!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", 0.82));
    if (!blob || blob.size >= archivo.size) return archivo;
    return new File([blob], "comprobante.jpg", { type: "image/jpeg" });
  } catch {
    return archivo;
  }
}
