"use client";

import { useRef, useState } from "react";
import { achicarFoto } from "@/lib/fotos";

/** Campo para subir una foto (se achica en el celular) o un PDF. */
export function CampoArchivo({
  nombre,
  etiqueta,
  aceptar = "image/*,application/pdf",
  alPreparar,
}: {
  nombre: string;
  etiqueta: string;
  aceptar?: string;
  alPreparar?: (preparando: boolean) => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const original = e.target.files?.[0];
    if (vista) URL.revokeObjectURL(vista);
    if (!original) {
      setVista(null);
      return;
    }
    setPreparando(true);
    alPreparar?.(true);
    const final = await achicarFoto(original);
    if (final !== original && entrada.current) {
      const dt = new DataTransfer();
      dt.items.add(final);
      entrada.current.files = dt.files;
    }
    setVista(final.type.startsWith("image/") ? URL.createObjectURL(final) : null);
    setPreparando(false);
    alPreparar?.(false);
  }

  return (
    <div>
      <label htmlFor={nombre} className="mb-1 block text-sm font-medium">
        {etiqueta}
      </label>
      <input
        ref={entrada}
        id={nombre}
        name={nombre}
        type="file"
        accept={aceptar}
        onChange={elegir}
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-marca-50 file:px-4 file:py-2.5 file:font-medium file:text-marca-800"
      />
      {preparando ? <p className="mt-1 text-sm text-stone-500">Preparando el archivo…</p> : null}
      {vista ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={vista}
          alt="Vista previa"
          className="mt-2 max-h-64 rounded-lg ring-1 ring-stone-200"
        />
      ) : null}
    </div>
  );
}
