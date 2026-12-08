import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { AnularConMotivo } from "@/components/AnularConMotivo";
import { enlaceDocumento } from "@/modules/gastos/queries";
import { anularFactura } from "@/modules/facturas/actions";
import { obtenerFactura } from "@/modules/facturas/queries";
import { nombreArchivoFactura } from "@/modules/facturas/rules";
import { CompartirPdf } from "@/modules/facturas/components/CompartirPdf";

export const metadata: Metadata = { title: "Factura" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ nueva?: string }> };

export default async function PaginaFactura({ params, searchParams }: Props) {
  const { id } = await params;
  const { nueva } = await searchParams;
  const [factura, permisos] = await Promise.all([obtenerFactura(id), permisosActuales()]);
  if (!factura) notFound();
  const enlace = factura.pdf ? await enlaceDocumento(factura.pdf) : null;
  const nombre = nombreArchivoFactura(
    factura.fecha,
    factura.receptor ?? factura.cliente.razon_social ?? factura.cliente.nombre,
  );
  const anulada = factura.estado === "anulada";

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link
        href={`/facturas?cliente=${factura.cliente.id}`}
        className="text-sm text-stone-500 hover:underline"
      >
        ← Facturas de {factura.cliente.nombre}
      </Link>
      {nueva ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          Factura guardada.
        </p>
      ) : null}
      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-sm text-stone-500">
          Factura {factura.numero}
          {anulada ? (
            <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-xs">Anulada</span>
          ) : null}
        </p>
        <h1 className={`text-3xl font-semibold tabular-nums ${anulada ? "line-through" : ""}`}>
          {formatearGs(factura.monto)}
        </h1>
        <Link href={`/clientes/${factura.cliente.id}`} className="font-medium hover:underline">
          {factura.cliente.nombre}
        </Link>
        <p className="mt-2 text-sm text-stone-600">
          {formatearFecha(factura.fecha)} · {factura.con_nombre ? "Con nombre" : "Sin nombre"}
          {factura.pedido ? (
            <>
              {" · "}
              <Link href={`/pedidos/${factura.pedido.id}`} className="underline">
                Pedido {factura.pedido.numero}
              </Link>
            </>
          ) : null}
        </p>
        {factura.notas ? <p className="mt-2 text-sm">{factura.notas}</p> : null}
        {anulada && factura.motivo_anulacion ? (
          <p className="mt-2 text-sm">Motivo de anulación: {factura.motivo_anulacion}</p>
        ) : null}
      </div>
      {enlace ? (
        <section className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <h2 className="font-medium">{nombre}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <CompartirPdf enlace={enlace} nombre={nombre} />
            <a
              href={enlace}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-marca-700 underline"
            >
              Abrir el PDF
            </a>
          </div>
        </section>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Falta el PDF de esta factura.
        </p>
      )}
      {!anulada && permisos.has("facturas.anular") ? (
        <AnularConMotivo
          accion={anularFactura.bind(null, factura.id)}
          que="factura"
          ejemplo="Ej.: error en el RUC, se emitió otra"
        />
      ) : null}
    </div>
  );
}
