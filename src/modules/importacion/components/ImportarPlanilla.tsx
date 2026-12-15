"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { formatearGs } from "@/lib/dinero";
import { importarPlanilla } from "../actions";
import type { ResultadoImportacion } from "../rules";

/**
 * Subir el archivo de la planilla: primero muestra qué entra (sin guardar) y recién al
 * confirmar lo guarda. Si se vuelve a subir, solo agrega lo nuevo.
 */
export function ImportarPlanilla() {
  const [texto, setTexto] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [vista, setVista] = useState<ResultadoImportacion | null>(null);
  const [hecho, setHecho] = useState<ResultadoImportacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    setVista(null);
    setHecho(null);
    setError(null);
    if (!archivo) return;
    const contenido = await archivo.text();
    setTexto(contenido);
    setNombre(archivo.name);
    iniciar(async () => {
      const r = await importarPlanilla(contenido, false).catch(() => ({
        error: "No se pudo leer el archivo. Probá de nuevo.",
      }));
      if ("vista" in r && r.vista) setVista(r.vista);
      else setError(r.error ?? "No se pudo leer el archivo.");
    });
  }

  function confirmar() {
    if (!texto) return;
    setError(null);
    iniciar(async () => {
      const r = await importarPlanilla(texto, true).catch(() => ({
        error: "No se pudo importar. Probá de nuevo: no se duplica nada.",
      }));
      if ("hecho" in r && r.hecho) {
        setHecho(r.hecho);
        setVista(null);
      } else setError(r.error ?? "No se pudo importar.");
    });
  }

  if (hecho) {
    return (
      <div className="space-y-4 rounded-2xl bg-marca-50 p-5 ring-1 ring-marca-100">
        <h2 className="text-xl text-marca-800">✓ Listo, la planilla ya está en la app</h2>
        <Resumen r={hecho} />
        <p className="text-sm text-stone-700">
          Desde ahora carguen todo acá. Si en la planilla se agregó algo después de armar el
          archivo, pedí un archivo nuevo y subilo: solo entra lo que falta.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-xl bg-marca-700 px-4 font-semibold text-white hover:bg-marca-800"
        >
          Ir a Hoy
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <label
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-marca-600 bg-white px-4 py-6 text-center hover:bg-marca-50 ${ocupado ? "pointer-events-none opacity-60" : ""}`}
      >
        <input type="file" accept=".json,application/json" onChange={elegir} className="sr-only" />
        <span className="font-semibold text-marca-800">
          {ocupado && !vista ? "Revisando el archivo…" : "📄 Elegir el archivo de la planilla"}
        </span>
        <span className="text-sm text-stone-600">
          {nombre || "El archivo .json que te mandó Claude"}
        </span>
      </label>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      {vista ? (
        <div className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-stone-200">
          <div>
            <h2 className="text-xl">Esto es lo que va a entrar</h2>
            <p className="text-sm text-stone-600">
              Todavía no se guardó nada. Revisá los números y confirmá.
            </p>
          </div>
          <Resumen r={vista} />
          <button
            type="button"
            onClick={confirmar}
            disabled={ocupado}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-marca-700 px-5 font-semibold text-white hover:bg-marca-800 disabled:opacity-50 sm:w-auto"
          >
            {ocupado ? "Importando…" : "Confirmar e importar"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Resumen({ r }: { r: ResultadoImportacion }) {
  const filas: [string, string, string?][] = [
    [
      "Clientes",
      `${r.clientes_nuevos} nuevos`,
      r.clientes_existentes ? `${r.clientes_existentes} ya estaban` : undefined,
    ],
    [
      "Productos",
      `${r.productos_nuevos} nuevos`,
      r.productos_existentes ? `${r.productos_existentes} ya estaban` : undefined,
    ],
    [
      "Pedidos",
      `${r.pedidos_nuevos} · ${formatearGs(r.pedidos_monto)}`,
      r.pedidos_ya_importados ? `${r.pedidos_ya_importados} ya importados` : undefined,
    ],
    [
      "Cobros",
      `${r.cobros_nuevos} · ${formatearGs(r.cobros_monto)}`,
      r.cobros_ya_importados ? `${r.cobros_ya_importados} ya importados` : undefined,
    ],
    [
      "Gastos y pagos",
      `${r.egresos_nuevos} · ${formatearGs(r.egresos_monto)}`,
      r.egresos_ya_importados ? `${r.egresos_ya_importados} ya importados` : undefined,
    ],
    [
      "Proveedores",
      `${r.proveedores_nuevos} nuevos`,
      r.proveedores_existentes ? `${r.proveedores_existentes} ya estaban` : undefined,
    ],
  ];
  return (
    <dl className="divide-y divide-stone-100 rounded-xl bg-stone-50 ring-1 ring-stone-200">
      {filas.map(([titulo, valor, extra]) => (
        <div key={titulo} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
          <dt className="font-medium">{titulo}</dt>
          <dd className="text-right tabular-nums">
            {valor}
            {extra ? <span className="block text-xs text-stone-500">{extra}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
