import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MODULOS, buscarModulo } from "@/lib/modulos";

type Props = { params: Promise<{ modulo: string }> };

export function generateStaticParams() {
  return MODULOS.map((m) => ({ modulo: m.ruta }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const modulo = buscarModulo((await params).modulo);
  return { title: modulo?.nombre ?? "Módulo" };
}

/** Pantalla provisoria de cada módulo hasta que se construya en su etapa. */
export default async function PaginaModulo({ params }: Props) {
  const modulo = buscarModulo((await params).modulo);
  if (!modulo) notFound();
  return (
    <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
      <h1 className="text-xl font-semibold">{modulo.nombre}</h1>
      <p className="mt-1 text-sm text-stone-600">{modulo.descripcion}</p>
      <p className="mt-4 text-sm">
        Este módulo se construye en la <strong>etapa {modulo.etapa}</strong>.
      </p>
    </div>
  );
}
