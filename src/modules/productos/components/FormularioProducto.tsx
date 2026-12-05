"use client";

import { useActionState } from "react";
import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { CATEGORIAS, UNIDADES } from "../rules";
import type { EstadoFormulario } from "../actions";
import type { Producto } from "../queries";

const estiloCampo =
  "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none";

type Props = {
  accion: (estado: EstadoFormulario, datos: FormData) => Promise<EstadoFormulario>;
  clave?: string;
  producto?: Producto;
  volver: string;
};

export function FormularioProducto({ accion, clave, producto, volver }: Props) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const error = (campo: string) =>
    estado.campo === campo ? <p className="mt-1 text-sm text-red-700">{estado.error}</p> : null;

  return (
    <form action={enviar} className="space-y-5">
      {clave ? <input type="hidden" name="clave" value={clave} /> : null}
      <div>
        <label htmlFor="nombre" className="block text-sm font-medium">
          Nombre
        </label>
        <input
          id="nombre"
          name="nombre"
          required
          autoComplete="off"
          placeholder="Ej.: Tomate"
          defaultValue={producto?.nombre}
          className={estiloCampo}
        />
        {error("nombre")}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="unidad" className="block text-sm font-medium">
            Se vende por
          </label>
          <select
            id="unidad"
            name="unidad"
            defaultValue={producto?.unidad ?? "kg"}
            className={estiloCampo}
          >
            {Object.entries(UNIDADES).map(([valor, u]) => (
              <option key={valor} value={valor}>
                {u.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="precio" className="block text-sm font-medium">
            Precio (Gs.)
          </label>
          <input
            id="precio"
            name="precio"
            required
            inputMode="numeric"
            placeholder="15.000"
            defaultValue={producto ? formatearGs(producto.precio).replace("Gs. ", "") : ""}
            className={estiloCampo}
          />
          {error("precio")}
        </div>
      </div>

      <div>
        <label htmlFor="categoria" className="block text-sm font-medium">
          Categoría
        </label>
        <select
          id="categoria"
          name="categoria"
          defaultValue={producto?.categoria ?? "verduras"}
          className={estiloCampo}
        >
          {Object.entries(CATEGORIAS).map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="notas" className="block text-sm font-medium">
          Notas (opcional)
        </label>
        <textarea
          id="notas"
          name="notas"
          rows={2}
          defaultValue={producto?.notas ?? ""}
          className={estiloCampo}
        />
        {error("notas")}
      </div>

      {estado.error && !estado.campo ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {estado.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={volver}
          className="rounded-lg px-4 py-3 text-center text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={enviando}
          className="rounded-lg bg-marca-700 px-5 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-60"
        >
          {enviando ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
