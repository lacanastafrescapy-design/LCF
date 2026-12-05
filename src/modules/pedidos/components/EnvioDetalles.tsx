"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { EnlaceWhatsApp } from "@/components/EnlaceWhatsApp";

export type DetalleParaEnviar = {
  id: string;
  numero: string;
  cliente: string;
  total: string;
  telefono: string | null;
  mensaje: string;
  cerrado: boolean;
  /** Cambia si se reabre y se vuelve a cerrar: así el detalle nuevo figura como no enviado. */
  clave: string;
};

const PREFIJO = "lcf:detalle-enviado:";
const EVENTO = "lcf:detalles-enviados";

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

function BotonCopiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}
      className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium hover:bg-stone-50"
    >
      {copiado ? "¡Copiado!" : etiqueta}
    </button>
  );
}

/** Lista de todos los pedidos del día con el botón para mandar cada detalle, de a uno. */
export function EnvioDetalles({
  detalles,
  lista,
  puedeCerrar,
}: {
  detalles: DetalleParaEnviar[];
  lista: string;
  puedeCerrar: boolean;
}) {
  const claves = detalles.map((d) => d.clave).join("|");
  const marcados = useSyncExternalStore(
    suscribir,
    () =>
      claves
        .split("|")
        .filter((c) => c && window.localStorage.getItem(PREFIJO + c))
        .join("|"),
    () => "",
  );
  const enviados = new Set(marcados.split("|").filter(Boolean));

  function marcar(clave: string, valor: boolean) {
    if (valor) window.localStorage.setItem(PREFIJO + clave, new Date().toISOString());
    else window.localStorage.removeItem(PREFIJO + clave);
    window.dispatchEvent(new Event(EVENTO));
  }

  const cantidadEnviados = detalles.filter((d) => enviados.has(d.clave)).length;

  return (
    <div className="space-y-5">
      <section className="space-y-2 rounded-xl bg-white p-4 ring-1 ring-stone-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Lista completa del día</h2>
          <div className="flex gap-2">
            <BotonCopiar texto={lista} etiqueta="Copiar lista" />
            <a
              href={`https://wa.me/?text=${encodeURIComponent(lista)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium hover:bg-stone-50"
            >
              Compartir
            </a>
          </div>
        </div>
        <details>
          <summary className="cursor-pointer text-sm text-stone-500">Ver la lista</summary>
          <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-stone-50 p-3 text-xs whitespace-pre-wrap">
            {lista}
          </pre>
        </details>
      </section>

      <p className="text-sm text-stone-600" aria-live="polite">
        Detalles enviados: <strong>{cantidadEnviados}</strong> de {detalles.length}
      </p>

      <ol className="space-y-3">
        {detalles.map((d, i) => {
          const enviado = enviados.has(d.clave);
          return (
            <li
              key={d.id}
              className={`space-y-3 rounded-xl p-4 ring-1 ${
                enviado ? "bg-marca-50 ring-marca-200" : "bg-white ring-stone-200"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-stone-500">
                    {i + 1}. <Link href={`/pedidos/${d.id}`}>{d.numero}</Link>
                  </p>
                  <p className="font-medium">{d.cliente}</p>
                  <p className="text-sm">{d.total}</p>
                </div>
                {enviado ? (
                  <span className="rounded-full bg-marca-100 px-2 py-1 text-xs font-medium text-marca-800">
                    ✓ Enviado
                  </span>
                ) : d.cerrado ? (
                  <span className="rounded-full bg-sky-100 px-2 py-1 text-xs text-sky-900">
                    Precios cerrados
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-900">
                    Precio estimado
                  </span>
                )}
              </div>

              <details>
                <summary className="cursor-pointer text-sm text-stone-500">Ver mensaje</summary>
                <pre className="mt-2 rounded-lg bg-stone-50 p-3 text-xs whitespace-pre-wrap">
                  {d.mensaje}
                </pre>
              </details>

              <div className="flex flex-wrap gap-2">
                {d.telefono ? (
                  <EnlaceWhatsApp
                    telefono={d.telefono}
                    mensaje={d.mensaje}
                    alAbrir={() => marcar(d.clave, true)}
                    className={`rounded-lg px-4 py-2.5 text-sm font-medium ${
                      enviado
                        ? "border border-stone-300 bg-white text-stone-700"
                        : "bg-marca-700 text-white hover:bg-marca-800"
                    }`}
                  >
                    {enviado ? "Enviar de nuevo" : d.cerrado ? "Enviar detalle" : "Enviar resumen"}
                  </EnlaceWhatsApp>
                ) : (
                  <BotonCopiar texto={d.mensaje} etiqueta="Copiar mensaje (sin teléfono)" />
                )}
                {!d.cerrado && puedeCerrar ? (
                  <Link
                    href={`/pedidos/${d.id}/costos`}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm hover:bg-stone-50"
                  >
                    Cargar costos y cerrar
                  </Link>
                ) : null}
                {enviado ? (
                  <button
                    type="button"
                    onClick={() => marcar(d.clave, false)}
                    className="px-2 text-sm text-stone-500 underline"
                  >
                    Desmarcar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => marcar(d.clave, true)}
                    className="px-2 text-sm text-stone-500 underline"
                  >
                    Marcar como enviado
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
