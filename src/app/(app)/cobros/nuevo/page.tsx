import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { formatearGs } from "@/lib/dinero";
import { hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { registrarCobro } from "@/modules/cobros/actions";
import { clientesParaCobro, saldoDeCliente } from "@/modules/cobros/queries";
import { FormularioCobro } from "@/modules/cobros/components/FormularioCobro";

export const metadata: Metadata = { title: "Registrar cobro" };

type Props = { searchParams: Promise<{ cliente?: string }> };

export default async function PaginaNuevoCobro({ searchParams }: Props) {
  const { cliente: clienteId } = await searchParams;
  const permisos = await permisosActuales();
  if (!permisos.has("cobros.registrar")) {
    return <p className="text-sm text-stone-600">No tenés permiso para registrar cobros.</p>;
  }
  const clientes = await clientesParaCobro();
  const inicial = clientes.find((c) => c.id === clienteId) ?? null;
  const saldo = inicial ? await saldoDeCliente(inicial.id) : null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/cobros" className="text-sm text-stone-500 hover:underline">
        ← Cobros
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Registrar cobro</h1>
      {saldo && saldo.saldo > 0 ? (
        <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-900">
          {saldo.nombre} debe <strong>{formatearGs(saldo.saldo)}</strong> en{" "}
          {saldo.pedidos_pendientes} pedido{saldo.pedidos_pendientes === 1 ? "" : "s"}.
        </p>
      ) : null}
      <FormularioCobro
        accion={registrarCobro}
        clave={randomUUID()}
        clientes={clientes}
        clienteInicial={inicial}
        montoSugerido={saldo && saldo.saldo > 0 ? formatearGs(saldo.saldo).replace("Gs. ", "") : ""}
        hoy={hoyEnParaguay()}
      />
    </div>
  );
}
