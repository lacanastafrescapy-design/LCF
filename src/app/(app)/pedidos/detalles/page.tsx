import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs, sumarGs } from "@/lib/dinero";
import { esFechaISO, formatearFechaConDia, hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { pagaEnvio } from "@/modules/clientes/rules";
import { pedidosDelDia } from "@/modules/pedidos/queries";
import { listaDelDia, resumenParaCliente } from "@/modules/pedidos/rules";
import { EnvioDetalles, type DetalleParaEnviar } from "@/modules/pedidos/components/EnvioDetalles";

export const metadata: Metadata = { title: "Enviar detalles" };

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

type Props = { searchParams: Promise<{ fecha?: string }> };

export default async function PaginaDetalles({ searchParams }: Props) {
  const { fecha: pedida } = await searchParams;
  const fecha = pedida && esFechaISO(pedida) ? pedida : hoyEnParaguay();
  const [pedidos, ajustes, permisos] = await Promise.all([
    pedidosDelDia(fecha),
    obtenerAjustes(),
    permisosActuales(),
  ]);

  const detalles: DetalleParaEnviar[] = pedidos.map((p) => {
    const cerrado = p.cerrado_en !== null;
    return {
      id: p.id,
      numero: p.numero,
      cliente: p.cliente.nombre,
      total: formatearGs(p.total),
      telefono: p.cliente.telefono,
      cerrado,
      clave: `${p.id}:${p.cerrado_en ?? "abierto"}`,
      mensaje: resumenParaCliente(
        p.cliente.nombre,
        p,
        cerrado ? ajustes.datos_transferencia : null,
        { sinCostoEnvio: !pagaEnvio(p.cliente.tipo) },
      ),
    };
  });
  const lista = listaDelDia(
    pedidos.map((p) => ({
      cliente: p.cliente.nombre,
      envio: p.envio,
      total: p.total,
      renglones: p.renglones,
    })),
  );
  const totalDia = sumarGs(pedidos.map((p) => p.total));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/pedidos" className="text-sm text-stone-500 hover:underline">
        ← Pedidos
      </Link>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Enviar detalles</h1>
        <p className="text-sm text-stone-600">
          Todos los pedidos de la entrega, uno debajo del otro. Mandá cada detalle cuando quieras;
          la app recuerda cuáles ya enviaste en este celular.
        </p>
      </div>

      <nav className="flex items-center justify-between gap-2 rounded-xl bg-white p-2 ring-1 ring-stone-200">
        <Link
          href={`/pedidos/detalles?fecha=${sumarDias(fecha, -1)}`}
          className="rounded-lg px-3 py-2 text-sm hover:bg-stone-100"
          aria-label="Día anterior"
        >
          ←
        </Link>
        <span className="text-center text-sm font-medium">
          Entrega {formatearFechaConDia(fecha)}
        </span>
        <Link
          href={`/pedidos/detalles?fecha=${sumarDias(fecha, 1)}`}
          className="rounded-lg px-3 py-2 text-sm hover:bg-stone-100"
          aria-label="Día siguiente"
        >
          →
        </Link>
      </nav>

      {pedidos.length === 0 ? (
        <p className="rounded-xl bg-white p-4 text-sm text-stone-500 ring-1 ring-stone-200">
          No hay pedidos para esta entrega.
        </p>
      ) : (
        <>
          <p className="text-sm">
            {pedidos.length} pedido{pedidos.length === 1 ? "" : "s"} · Total{" "}
            <strong>{formatearGs(totalDia)}</strong>
          </p>
          {!ajustes.datos_transferencia ? (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Falta cargar los datos de transferencia en{" "}
              <Link href="/ajustes" className="underline">
                Ajustes
              </Link>
              .
            </p>
          ) : null}
          <EnvioDetalles
            detalles={detalles}
            lista={lista}
            puedeCerrar={permisos.has("pedidos.cerrar")}
          />
        </>
      )}
    </div>
  );
}
