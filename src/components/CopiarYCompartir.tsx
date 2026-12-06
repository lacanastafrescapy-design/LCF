"use client";

import { useState } from "react";

/** Copiar un texto o compartirlo por WhatsApp (eligiendo el chat). */
export function CopiarYCompartir({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        }}
        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium hover:bg-stone-50"
      >
        {copiado ? "¡Copiado!" : "Copiar"}
      </button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg bg-marca-700 px-3 py-2 text-sm font-medium text-white hover:bg-marca-800"
      >
        Compartir por WhatsApp
      </a>
    </div>
  );
}
