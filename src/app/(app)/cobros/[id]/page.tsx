import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { anularCobro } from "@/modules/cobros/actions";
import { enlaceComprobante, obtenerCobro, saldoDeCliente } from "@/modules/cobros/queries";
import { MEDIOS } from "@/modules/cobros/rules";
import { AnularCobro } from "@/modules/cobros/components/AnularCobro";

export const metadata: Metadata = { title: "Cobro" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> };

export default async function PaginaCobro({ params, searchParams }: Props) {
  const { id } = await params;
  const { nuevo } = await searchParams;
  const [cobro, permisos] = await Promise.all([obtenerCobro(id), permisosActuales()]);
  if (!cobro) notFound();
  const [enlace, saldo] = await Promise.all([
    cobro.comprobante ? enlaceComprobante(cobro.comprobante) : Promise.resolve(null),
    saldoDeCliente(cobro.cliente.id),
  ]);
  const esPdf = cobro.comprobante?.endsWith(".pdf");
  const anulado = cobro.estado === "anulado";

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/cobros" className="text-sm text-stone-500 hover:underline">
        ← Cobros
      </Link>
      {nuevo ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          Cobro guardado.{" "}
          {saldo
            ? saldo.saldo > 0
              ? `${cobro.cliente.nombre} todavía debe ${formatearGs(saldo.saldo)}.`
              : saldo.saldo < 0
                ? `${cobro.cliente.nombre} queda con ${formatearGs(-saldo.saldo)} a favor.`
                : `${cobro.cliente.nombre} quedó al día.`
            : null}
        </p>
      ) : null}

      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-sm text-stone-500">
          {cobro.numero}
          {anulado ? (
            <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-xs">Anulado</span>
          ) : null}
        </p>
        <h1 className={`text-3xl font-semibold tabular-nums ${anulado ? "line-through" : ""}`}>
          {formatearGs(cobro.monto)}
        </h1>
        <Link href={`/clientes/${cobro.cliente.id}`} className="font-medium hover:underline">
          {cobro.cliente.nombre}
        </Link>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-stone-500">Fecha</dt>
            <dd>{formatearFecha(cobro.fecha)}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Medio</dt>
            <dd>{MEDIOS[cobro.medio]}</dd>
          </div>
          {cobro.referencia ? (
            <div>
              <dt className="text-stone-500">N.º de operación</dt>
              <dd>{cobro.referencia}</dd>
            </div>
          ) : null}
          {cobro.notas ? (
            <div className="col-span-2">
              <dt className="text-stone-500">Notas</dt>
              <dd>{cobro.notas}</dd>
            </div>
          ) : null}
          {anulado && cobro.motivo_anulacion ? (
            <div className="col-span-2">
              <dt className="text-stone-500">Motivo de anulación</dt>
              <dd>{cobro.motivo_anulacion}</dd>
            </div>
          ) : null}
        </dl>
      </div>

      {enlace ? (
        <section className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <h2 className="mb-2 font-medium">Comprobante</h2>
          {esPdf ? (
            <a
              href={enlace}
              target="_blank"
              rel="noopener noreferrer"
              className="text-marca-700 underline"
            >
              Abrir el PDF
            </a>
          ) : (
            <a href={enlace} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={enlace}
                alt="Comprobante de la transferencia"
                className="max-h-[70vh] rounded-lg"
              />
            </a>
          )}
        </section>
      ) : null}

      {!anulado && permisos.has("cobros.anular") ? (
        <AnularCobro accion={anularCobro.bind(null, cobro.id)} />
      ) : null}
    </div>
  );
}
