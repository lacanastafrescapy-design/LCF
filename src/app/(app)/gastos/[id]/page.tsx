import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { AnularConMotivo } from "@/components/AnularConMotivo";
import { MEDIOS } from "@/modules/cobros/rules";
import { anularEgreso } from "@/modules/gastos/actions";
import { enlaceDocumento, obtenerEgreso } from "@/modules/gastos/queries";
import { CATEGORIAS } from "@/modules/gastos/rules";

export const metadata: Metadata = { title: "Gasto" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> };

export default async function PaginaGasto({ params, searchParams }: Props) {
  const { id } = await params;
  const { nuevo } = await searchParams;
  const [egreso, permisos] = await Promise.all([obtenerEgreso(id), permisosActuales()]);
  if (!egreso) notFound();
  const enlace = egreso.comprobante ? await enlaceDocumento(egreso.comprobante) : null;
  const anulado = egreso.estado === "anulado";
  const categoria = CATEGORIAS[egreso.categoria];

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/gastos" className="text-sm text-stone-500 hover:underline">
        ← Gastos
      </Link>
      {nuevo ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          Guardado.{" "}
          <Link href="/gastos/nuevo" className="underline">
            Cargar otro
          </Link>
        </p>
      ) : null}
      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-sm text-stone-500">
          {egreso.numero} · {categoria.emoji} {categoria.nombre}
          {anulado ? (
            <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-xs">Anulado</span>
          ) : null}
        </p>
        <h1 className={`text-3xl font-semibold tabular-nums ${anulado ? "line-through" : ""}`}>
          {formatearGs(egreso.monto)}
        </h1>
        {egreso.proveedor ? <p className="font-medium">{egreso.proveedor.nombre}</p> : null}
        {egreso.descripcion ? <p>{egreso.descripcion}</p> : null}
        <p className="mt-2 text-sm text-stone-600">
          {formatearFecha(egreso.fecha)} · {MEDIOS[egreso.medio]}
        </p>
        {anulado && egreso.motivo_anulacion ? (
          <p className="mt-2 text-sm">Motivo de anulación: {egreso.motivo_anulacion}</p>
        ) : null}
      </div>
      {enlace ? (
        <section className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <h2 className="mb-2 font-medium">Comprobante</h2>
          {egreso.comprobante?.endsWith(".pdf") ? (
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
              <img src={enlace} alt="Comprobante" className="max-h-[70vh] rounded-lg" />
            </a>
          )}
        </section>
      ) : null}
      {!anulado && permisos.has("gastos.anular") ? (
        <AnularConMotivo
          accion={anularEgreso.bind(null, egreso.id)}
          que="gasto"
          ejemplo="Ej.: se cargó dos veces"
        />
      ) : null}
    </div>
  );
}
