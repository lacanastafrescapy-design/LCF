"use client";

import { useEffect, useRef } from "react";

/**
 * Enlace "LCF Facturar" para arrastrar a la barra de marcadores. React no deja poner
 * `javascript:` en un href, así que se pone después de montar.
 */
export function EnlaceMarcador({ codigo }: { codigo: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    ref.current?.setAttribute("href", codigo);
  }, [codigo]);
  return (
    <a
      ref={ref}
      onClick={(e) => e.preventDefault()}
      className="inline-block cursor-grab rounded-lg bg-marca-700 px-4 py-2 font-medium text-white shadow"
    >
      LCF Facturar
    </a>
  );
}
