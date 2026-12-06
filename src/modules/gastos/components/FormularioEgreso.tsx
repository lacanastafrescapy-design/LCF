"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { CampoArchivo } from "@/components/CampoArchivo";
import { MEDIOS } from "@/modules/cobros/rules";
import type { EstadoEgreso } from "../actions";
import { CATEGORIAS, type Categoria } from "../rules";

const estiloCampo =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none";

export function FormularioEgreso({
  accion,
  clave,
  proveedores,
  categoriaInicial,
  proveedorInicial,
  montoSugerido,
  hoy,
}: {
  accion: (estado: EstadoEgreso, datos: FormData) => Promise<EstadoEgreso>;
  clave: string;
  proveedores: { id: string; nombre: string }[];
  categoriaInicial: Categoria;
  proveedorInicial: string;
  montoSugerido: string;
  hoy: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [categoria, setCategoria] = useState<Categoria>(categoriaInicial);
  const [medio, setMedio] = useState<keyof typeof MEDIOS>("efectivo");
  const [preparando, setPreparando] = useState(false);

  return (
    <form action={enviar} className="space-y-5">
      <input type="hidden" name="clave" value={clave} />
      <fieldset>
        <legend className="mb-1 text-sm font-medium">¿Qué es?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(CATEGORIAS) as Categoria[]).map((c) => (
            <label
              key={c}
              className={`cursor-pointer rounded-full px-3 py-2 text-sm ring-1 ${
                categoria === c
                  ? "bg-marca-700 text-white ring-marca-700"
                  : "bg-white text-stone-700 ring-stone-300"
              }`}
            >
              <input
                type="radio"
                name="categoria"
                value={c}
                checked={categoria === c}
                onChange={() => setCategoria(c)}
                className="sr-only"
              />
              {CATEGORIAS[c].emoji} {CATEGORIAS[c].nombre}
            </label>
          ))}
        </div>
        {categoria === "retiro_socio" ? (
          <p className="mt-2 text-xs text-stone-500">
            Dinero que sale de la empresa para el dueño. No cuenta como gasto del negocio.
          </p>
        ) : null}
        {categoria === "proveedor" ? (
          <p className="mt-2 text-xs text-stone-500">
            Lo que le pagás a Juanca salda el costo de los pedidos: no se resta dos veces.
          </p>
        ) : null}
      </fieldset>

      {categoria === "proveedor" ? (
        <div>
          <label htmlFor="proveedor_id" className="mb-1 block text-sm font-medium">
            Proveedor
          </label>
          <select
            id="proveedor_id"
            name="proveedor_id"
            defaultValue={proveedorInicial || proveedores[0]?.id || ""}
            className={estiloCampo}
          >
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
          {proveedores.length === 0 ? (
            <p className="mt-1 text-sm text-stone-500">
              Primero cargá el proveedor en{" "}
              <Link href="/compras" className="underline">
                Compras
              </Link>
              .
            </p>
          ) : null}
        </div>
      ) : (
        <input type="hidden" name="proveedor_id" value="" />
      )}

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
            placeholder="50.000"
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
        <legend className="mb-1 text-sm font-medium">¿Cómo se pagó?</legend>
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
        <label htmlFor="descripcion" className="mb-1 block text-sm font-medium">
          {["otros", "colaboradores"].includes(categoria)
            ? "¿En qué fue / a quién?"
            : "Detalle (opcional)"}
        </label>
        <input
          id="descripcion"
          name="descripcion"
          placeholder={categoria === "colaboradores" ? "Ej.: reparto del martes 1/12" : ""}
          className={estiloCampo}
        />
      </div>

      <CampoArchivo
        nombre="comprobante"
        etiqueta="Foto del comprobante o factura (opcional)"
        alPreparar={setPreparando}
      />

      {estado.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {estado.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href="/gastos"
          className="rounded-lg px-4 py-3 text-center text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={enviando || preparando}
          className="rounded-lg bg-marca-700 px-5 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-50"
        >
          {enviando ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
