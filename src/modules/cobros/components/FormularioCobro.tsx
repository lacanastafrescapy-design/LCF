"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { EstadoCobro } from "../actions";
import { MEDIOS } from "../rules";

type ClienteOpcion = { id: string; nombre: string };

const estiloCampo =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none";

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Achica la foto en el celular (máx. 1600 px, JPG) para que suba rápido. */
async function achicarFoto(archivo: File): Promise<File> {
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

export function FormularioCobro({
  accion,
  clave,
  clientes,
  clienteInicial,
  montoSugerido,
  hoy,
}: {
  accion: (estado: EstadoCobro, datos: FormData) => Promise<EstadoCobro>;
  clave: string;
  clientes: ClienteOpcion[];
  clienteInicial: ClienteOpcion | null;
  montoSugerido: string;
  hoy: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [cliente, setCliente] = useState<ClienteOpcion | null>(clienteInicial);
  const [buscar, setBuscar] = useState("");
  const [medio, setMedio] = useState<keyof typeof MEDIOS>("transferencia");
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const filtrados = useMemo(() => {
    const q = sinTildes(buscar.trim());
    if (!q) return [];
    return clientes.filter((c) => sinTildes(c.nombre).includes(q)).slice(0, 8);
  }, [buscar, clientes]);

  async function elegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const original = e.target.files?.[0];
    if (vistaPrevia) URL.revokeObjectURL(vistaPrevia);
    if (!original) {
      setVistaPrevia(null);
      return;
    }
    setPreparando(true);
    const final = await achicarFoto(original);
    if (final !== original && entrada.current) {
      const dt = new DataTransfer();
      dt.items.add(final);
      entrada.current.files = dt.files;
    }
    setVistaPrevia(final.type.startsWith("image/") ? URL.createObjectURL(final) : null);
    setPreparando(false);
  }

  return (
    <form action={enviar} className="space-y-5">
      <input type="hidden" name="clave" value={clave} />
      <input type="hidden" name="cliente_id" value={cliente?.id ?? ""} />

      <section>
        <h2 className="mb-1 text-sm font-medium">Cliente</h2>
        {cliente ? (
          <div className="flex items-center justify-between rounded-lg bg-white px-3 py-3 ring-1 ring-stone-300">
            <span className="font-medium">{cliente.nombre}</span>
            <button
              type="button"
              onClick={() => setCliente(null)}
              className="text-sm font-medium text-marca-700"
            >
              Cambiar
            </button>
          </div>
        ) : (
          <div className="relative">
            <input
              type="search"
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder="Buscar cliente"
              aria-label="Buscar cliente"
              autoComplete="off"
              className={estiloCampo}
            />
            {filtrados.length > 0 ? (
              <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-stone-200">
                {filtrados.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setCliente(c);
                        setBuscar("");
                      }}
                      className="block w-full px-3 py-3 text-left hover:bg-marca-50"
                    >
                      {c.nombre}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="monto" className="mb-1 block text-sm font-medium">
            Monto (Gs.)
          </label>
          <input
            id="monto"
            name="monto"
            inputMode="numeric"
            required
            defaultValue={montoSugerido}
            placeholder="74.000"
            className={estiloCampo}
          />
        </div>
        <div>
          <label htmlFor="fecha" className="mb-1 block text-sm font-medium">
            Fecha
          </label>
          <input
            id="fecha"
            name="fecha"
            type="date"
            required
            defaultValue={hoy}
            min="2026-12-01"
            className={estiloCampo}
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">¿Cómo pagó?</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(MEDIOS).map(([valor, nombre]) => (
            <label
              key={valor}
              className={`cursor-pointer rounded-full px-4 py-2 text-sm ring-1 ${
                medio === valor
                  ? "bg-marca-700 text-white ring-marca-700"
                  : "bg-white text-stone-700 ring-stone-300"
              }`}
            >
              <input
                type="radio"
                name="medio"
                value={valor}
                checked={medio === valor}
                onChange={() => setMedio(valor as keyof typeof MEDIOS)}
                className="sr-only"
              />
              {nombre}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="comprobante" className="mb-1 block text-sm font-medium">
          Foto del comprobante {medio === "transferencia" ? "" : "(opcional)"}
        </label>
        <input
          ref={entrada}
          id="comprobante"
          name="comprobante"
          type="file"
          accept="image/*,application/pdf"
          onChange={elegirArchivo}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-marca-50 file:px-4 file:py-2.5 file:font-medium file:text-marca-800"
        />
        {preparando ? <p className="mt-1 text-sm text-stone-500">Preparando la foto…</p> : null}
        {vistaPrevia ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={vistaPrevia}
            alt="Vista previa del comprobante"
            className="mt-2 max-h-64 rounded-lg ring-1 ring-stone-200"
          />
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="referencia" className="mb-1 block text-sm font-medium">
            N.º de operación {medio === "transferencia" ? "(si no hay foto)" : "(opcional)"}
          </label>
          <input id="referencia" name="referencia" className={estiloCampo} />
        </div>
        <div>
          <label htmlFor="notas" className="mb-1 block text-sm font-medium">
            Notas
          </label>
          <input id="notas" name="notas" className={estiloCampo} />
        </div>
      </div>

      {estado.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {estado.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href="/cobros"
          className="rounded-lg px-4 py-3 text-center text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={enviando || preparando || !cliente}
          className="rounded-lg bg-marca-700 px-5 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-50"
        >
          {enviando ? "Guardando…" : "Guardar cobro"}
        </button>
      </div>
    </form>
  );
}
