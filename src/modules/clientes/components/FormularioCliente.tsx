"use client";

import { useActionState } from "react";
import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { DIAS, TIPOS_CLIENTE, mostrarTelefono } from "../rules";
import type { EstadoFormulario } from "../actions";
import type { Cliente } from "../queries";

const estiloCampo =
  "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none";

type Props = {
  accion: (estado: EstadoFormulario, datos: FormData) => Promise<EstadoFormulario>;
  clave?: string;
  cliente?: Cliente;
  volver: string;
};

export function FormularioCliente({ accion, clave, cliente, volver }: Props) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const error = (campo: string) =>
    estado.campo === campo ? <p className="mt-1 text-sm text-red-700">{estado.error}</p> : null;

  return (
    <form action={enviar} className="space-y-5">
      {clave ? <input type="hidden" name="clave" value={clave} /> : null}

      <Campo etiqueta="Nombre" para="nombre">
        <input
          id="nombre"
          name="nombre"
          required
          autoComplete="off"
          defaultValue={cliente?.nombre}
          className={estiloCampo}
        />
        {error("nombre")}
      </Campo>

      <div className="grid gap-5 sm:grid-cols-2">
        <Campo etiqueta="Celular (WhatsApp)" para="telefono">
          <input
            id="telefono"
            name="telefono"
            type="tel"
            inputMode="tel"
            placeholder="0981 123 456"
            defaultValue={cliente?.telefono ? mostrarTelefono(cliente.telefono) : ""}
            className={estiloCampo}
          />
          {error("telefono")}
        </Campo>
        <Campo etiqueta="Tipo" para="tipo">
          <select
            id="tipo"
            name="tipo"
            defaultValue={cliente?.tipo ?? "particular"}
            className={estiloCampo}
          >
            {Object.entries(TIPOS_CLIENTE).map(([valor, texto]) => (
              <option key={valor} value={valor}>
                {texto}
              </option>
            ))}
          </select>
        </Campo>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Campo etiqueta="Zona o barrio" para="zona">
          <input id="zona" name="zona" defaultValue={cliente?.zona ?? ""} className={estiloCampo} />
          {error("zona")}
        </Campo>
        <Campo etiqueta="Dirección" para="direccion">
          <input
            id="direccion"
            name="direccion"
            defaultValue={cliente?.direccion ?? ""}
            className={estiloCampo}
          />
          {error("direccion")}
        </Campo>
      </div>

      <Campo etiqueta="Ubicación en Google Maps (opcional)" para="ubicacion_url">
        <input
          id="ubicacion_url"
          name="ubicacion_url"
          type="url"
          inputMode="url"
          placeholder="https://maps.app.goo.gl/…"
          defaultValue={cliente?.ubicacion_url ?? ""}
          className={estiloCampo}
        />
        {error("ubicacion_url")}
      </Campo>

      <fieldset className="space-y-4 rounded-xl border border-stone-200 p-4">
        <legend className="px-1 text-sm font-medium">Pedidos</legend>
        <div>
          <p className="text-sm">Días en que suele pedir (sin marcar = cualquier día)</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DIAS.map(([n, t]) => (
              <label
                key={n}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-stone-300 has-[:checked]:bg-marca-50 has-[:checked]:ring-marca-600"
              >
                <input
                  type="checkbox"
                  name="dias_pedido"
                  value={n}
                  defaultChecked={cliente?.dias_pedido?.includes(n)}
                  className="h-4 w-4 accent-marca-700"
                />
                {t}
              </label>
            ))}
          </div>
        </div>
        <Campo etiqueta="Presupuesto fijo por entrega (empresas, opcional)" para="presupuesto_fijo">
          <input
            id="presupuesto_fijo"
            name="presupuesto_fijo"
            inputMode="numeric"
            placeholder="200.000"
            defaultValue={
              cliente?.presupuesto_fijo
                ? formatearGs(Number(cliente.presupuesto_fijo)).replace("Gs. ", "")
                : ""
            }
            className={estiloCampo}
          />
          {error("presupuesto_fijo")}
        </Campo>
        <Campo
          etiqueta="Cobrar cada cuántas entregas (empresas, opcional)"
          para="entregas_por_ciclo"
        >
          <input
            id="entregas_por_ciclo"
            name="entregas_por_ciclo"
            inputMode="numeric"
            placeholder="Vacío = cada pedido. MIPAC: 8"
            defaultValue={cliente?.entregas_por_ciclo ?? ""}
            className={estiloCampo}
          />
          {error("entregas_por_ciclo")}
        </Campo>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-stone-200 p-4">
        <legend className="px-1 text-sm font-medium">Facturación</legend>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="requiere_factura"
            defaultChecked={cliente?.requiere_factura}
            className="h-5 w-5 accent-marca-700"
          />
          Pide factura
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="RUC o CI" para="documento">
            <input
              id="documento"
              name="documento"
              inputMode="numeric"
              placeholder="80012345-6"
              defaultValue={cliente?.documento ?? ""}
              className={estiloCampo}
            />
            {error("documento")}
          </Campo>
          <Campo etiqueta="Razón social" para="razon_social">
            <input
              id="razon_social"
              name="razon_social"
              defaultValue={cliente?.razon_social ?? ""}
              className={estiloCampo}
            />
            {error("razon_social")}
          </Campo>
        </div>
      </fieldset>

      <Campo etiqueta="Notas" para="notas">
        <textarea
          id="notas"
          name="notas"
          rows={3}
          placeholder="Horario preferido, cómo le gusta el pedido…"
          defaultValue={cliente?.notas ?? ""}
          className={estiloCampo}
        />
        {error("notas")}
      </Campo>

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

function Campo({
  etiqueta,
  para,
  children,
}: {
  etiqueta: string;
  para: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={para} className="block text-sm font-medium">
        {etiqueta}
      </label>
      {children}
    </div>
  );
}
