import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { obtenerPedido } from "@/modules/pedidos/queries";
import { mostrarCantidad, resumenParaCliente, siguienteEstado } from "@/modules/pedidos/rules";
import { cambiarEstado } from "@/modules/pedidos/actions";
import { AnularPedido, BotonEstado } from "@/modules/pedidos/components/AccionesPedido";
import { EtiquetaEstado } from "@/modules/pedidos/components/TarjetaPedido";
import { enlaceWhatsApp } from "@/modules/clientes/rules";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string; guardado?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pedido = await obtenerPedido((await params).id);
  return { title: pedido?.numero ?? "Pedido" };
}

export default async function PaginaPedido({ params, searchParams }: Props) {
  const { id } = await params;
  const { nuevo, guardado } = await searchParams;
  const [pedido, permisos] = await Promise.all([obtenerPedido(id), permisosActuales()]);
  if (!pedido) notFound();
  const abierto = pedido.estado === "tomado" || pedido.estado === "confirmado";
  const proximo = siguienteEstado(pedido.estado);
  const puedeAvanzar =
    proximo === "confirmado"
      ? permisos.has("pedidos.editar")
      : proximo === "entregado"
        ? permisos.has("pedidos.entregar")
        : false;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/pedidos" className="text-sm text-stone-500 hover:underline">
        ← Pedidos
      </Link>

      {nuevo || guardado ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          {nuevo ? "Pedido guardado." : "Cambios guardados."}
        </p>
      ) : null}

      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-stone-500">{pedido.numero}</p>
            <h1 className="text-2xl font-semibold tracking-tight">
              <Link href={`/clientes/${pedido.cliente.id}`} className="hover:underline">
                {pedido.cliente.nombre}
              </Link>
            </h1>
            <p className="mt-1 text-sm">
              Entrega {formatearFecha(pedido.fecha_entrega)}
              {pedido.cliente.zona ? ` · ${pedido.cliente.zona}` : ""}
            </p>
          </div>
          <EtiquetaEstado estado={pedido.estado} />
        </div>

        <ul className="mt-5 divide-y divide-stone-100 text-sm">
          {pedido.renglones.map((r) => (
            <li key={r.id} className="flex justify-between gap-3 py-2">
              <span>
                {mostrarCantidad(r.cantidad)} {r.unidad} · {r.descripcion}
                <span className="block text-stone-500 tabular-nums">
                  x {formatearGs(r.precio_unitario)}
                </span>
              </span>
              <span className="tabular-nums">{formatearGs(r.subtotal)}</span>
            </li>
          ))}
          {pedido.envio > 0 ? (
            <li className="flex justify-between py-2">
              <span>Envío</span>
              <span className="tabular-nums">{formatearGs(pedido.envio)}</span>
            </li>
          ) : null}
          <li className="flex justify-between pt-3 text-lg font-semibold text-marca-800">
            <span>Total</span>
            <span className="tabular-nums">{formatearGs(pedido.total)}</span>
          </li>
        </ul>

        {pedido.notas ? (
          <p className="mt-4 rounded-lg bg-stone-50 p-3 text-sm">📝 {pedido.notas}</p>
        ) : null}
        {pedido.estado === "anulado" ? (
          <p className="mt-4 rounded-lg bg-stone-100 p-3 text-sm">
            <strong>Anulado.</strong> Motivo: {pedido.motivo_anulacion}
          </p>
        ) : null}
      </div>

      {abierto ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          {proximo && puedeAvanzar ? (
            <BotonEstado
              accion={cambiarEstado.bind(null, id, proximo)}
              texto={proximo === "confirmado" ? "Confirmar pedido" : "Marcar entregado"}
            />
          ) : null}
          {pedido.estado === "tomado" && permisos.has("pedidos.entregar") ? (
            <BotonEstado
              accion={cambiarEstado.bind(null, id, "entregado")}
              texto="Marcar entregado"
            />
          ) : null}
          {permisos.has("pedidos.editar") ? (
            <Link
              href={`/pedidos/${id}/editar`}
              className="rounded-lg px-4 py-3 text-center font-medium text-marca-700 ring-1 ring-marca-600 hover:bg-marca-50"
            >
              Modificar
            </Link>
          ) : null}
        </div>
      ) : null}

      {pedido.cliente.telefono && pedido.estado !== "anulado" ? (
        <a
          href={enlaceWhatsApp(
            pedido.cliente.telefono,
            resumenParaCliente(pedido.cliente.nombre, pedido),
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 font-medium text-white hover:brightness-95"
        >
          Mandar el pedido por WhatsApp
        </a>
      ) : null}

      {pedido.estado !== "anulado" && permisos.has("pedidos.anular") ? (
        <AnularPedido accion={cambiarEstado.bind(null, id, "anulado")} />
      ) : null}
    </div>
  );
}
