"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { CampoArchivo } from "@/components/CampoArchivo";
import type { EstadoFactura } from "../actions";

const estiloCampo =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none";

export type DatosIniciales = {
  cliente: {
    id: string;
    nombre: string;
    documento: string | null;
    razon_social: string | null;
    requiere_factura: boolean;
  };
  pedido: { id: string; numero: string } | null;
  monto: string;
  fecha: string;
};

export function FormularioFactura({
  accion,
  clave,
  inicial,
}: {
  accion: (estado: EstadoFactura, datos: FormData) => Promise<EstadoFactura>;
  clave: string;
  inicial: DatosIniciales;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [preparando, setPreparando] = useState(false);
  const { cliente, pedido } = inicial;
  return (
    <form action={enviar} className="space-y-5">
      <input type="hidden" name="clave" value={clave} />
      <input type="hidden" name="cliente_id" value={cliente.id} />
      <input type="hidden" name="pedido_id" value={pedido?.id ?? ""} />

      <div className="rounded-xl bg-white p-4 text-sm ring-1 ring-stone-200">
        <p className="font-medium">{cliente.nombre}</p>
        {pedido ? <p className="text-stone-500">Pedido {pedido.numero}</p> : null}
        <p className="mt-2 text-stone-600">
          Para la DNIT:{" "}
          {cliente.documento
            ? `${cliente.razon_social ?? cliente.nombre} · RUC/CI ${cliente.documento}`
            : "sin RUC cargado (va sin nombre)"}
        </p>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">¿La factura va con nombre?</legend>
        <div className="flex gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="con_nombre"
              value="si"
              defaultChecked={Boolean(cliente.documento)}
              className="accent-marca-700"
            />
            Con nombre y RUC
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="con_nombre"
              value="no"
              defaultChecked={!cliente.documento}
              className="accent-marca-700"
            />
            Sin nombre
          </label>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="numero" className="mb-1 block text-sm font-medium">
            N.º de factura
          </label>
          <input
            id="numero"
            name="numero"
            required
            placeholder="001-001-0000123"
            inputMode="numeric"
            className={estiloCampo}
          />
        </div>
        <div>
          <label htmlFor="monto" className="mb-1 block text-sm font-medium">
            Total (Gs.)
          </label>
          <input
            id="monto"
            name="monto"
            required
            inputMode="numeric"
            defaultValue={inicial.monto}
            className={estiloCampo}
          />
        </div>
        <div>
          <label htmlFor="fecha" className="mb-1 block text-sm font-medium">
            Fecha de la factura
          </label>
          <input
            id="fecha"
            name="fecha"
            type="date"
            required
            min="2026-12-01"
            defaultValue={inicial.fecha}
            className={estiloCampo}
          />
        </div>
        <div>
          <label htmlFor="notas" className="mb-1 block text-sm font-medium">
            Notas
          </label>
          <input id="notas" name="notas" className={estiloCampo} />
        </div>
      </div>

      <CampoArchivo
        nombre="pdf"
        etiqueta="PDF de la factura (lo descargás de la DNIT)"
        aceptar="application/pdf"
        alPreparar={setPreparando}
      />

      {estado.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {estado.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href="/facturas"
          className="rounded-lg px-4 py-3 text-center text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={enviando || preparando}
          className="rounded-lg bg-marca-700 px-5 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-50"
        >
          {enviando ? "Guardando…" : "Guardar factura"}
        </button>
      </div>
    </form>
  );
}
