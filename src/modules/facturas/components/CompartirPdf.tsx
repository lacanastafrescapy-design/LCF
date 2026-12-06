"use client";

import { useState } from "react";

/**
 * Comparte el PDF desde el celular (WhatsApp, correo, Drive…) con el nombre
 * "fecha del pedido + cliente". Si el navegador no puede compartir archivos, lo descarga.
 */
export function CompartirPdf({ enlace, nombre }: { enlace: string; nombre: string }) {
  const [estado, setEstado] = useState<"listo" | "cargando" | "error">("listo");

  async function compartir() {
    setEstado("cargando");
    try {
      const respuesta = await fetch(enlace);
      const blob = await respuesta.blob();
      const archivo = new File([blob], nombre, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [archivo] })) {
        await navigator.share({ files: [archivo], title: nombre });
      } else {
        const url = URL.createObjectURL(archivo);
        const a = document.createElement("a");
        a.href = url;
        a.download = nombre;
        a.click();
        URL.revokeObjectURL(url);
      }
      setEstado("listo");
    } catch (e) {
      setEstado((e as Error).name === "AbortError" ? "listo" : "error");
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={compartir}
        disabled={estado === "cargando"}
        className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800 disabled:opacity-60"
      >
        {estado === "cargando" ? "Preparando…" : "Compartir PDF"}
      </button>
      {estado === "error" ? (
        <p className="mt-1 text-sm text-red-700">No se pudo compartir. Probá con “Abrir el PDF”.</p>
      ) : null}
    </div>
  );
}
