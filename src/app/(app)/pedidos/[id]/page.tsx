import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { obtenerPedido } from "@/modules/pedidos/queries";
import {
  ganancia,
  mostrarCantidad,
  resumenParaCliente,
  siguienteEstado,
} from "@/modules/pedidos/rules";
import { cambiarEstado, cerrarPedido, reabrirPedido } from "@/modules/pedidos/actions";
import {
  AnularPedido,
  BotonEstado,
  ReabrirPedido,
} from "@/modules/pedidos/components/AccionesPedido";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { EtiquetaEstado } from "@/modules/pedidos/components/TarjetaPedido";
import { pagaEnvio } from "@/modules/clientes/rules";
import { EnlaceWhatsApp } from "@/components/EnlaceWhatsApp";
import { facturaDePedido } from "@/modules/facturas/queries";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string; guardado?: string; cerrado?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pedido = await obtenerPedido((await params).id);
  return { title: pedido?.numero ?? "Pedido" };
}

export default async function PaginaPedido({ params, searchParams }: Props) {
  const { id } = await params;
  const { nuevo, guardado, cerrado } = await searchParams;
  const [pedido, permisos, ajustes] = await Promise.all([
    obtenerPedido(id),
    permisosActuales(),
    obtenerAjustes(),
  ]);
  if (!pedido) notFound();
  const factura =
    pedido.cerrado_en !== null && permisos.has("facturas.ver")
      ? await facturaDePedido(pedido.id)
      : null;
  const anulado = pedido.estado === "anulado";
  const bloqueado = pedido.cerrado_en !== null;
  const editable = !anulado && !bloqueado;
  // Lo entregado solo lo corrige quien puede cerrar (cambia lo que debe el cliente).
  const puedeCorregir =
    permisos.has("pedidos.editar") &&
    (pedido.estado !== "entregado" || permisos.has("pedidos.cerrar"));
  const g = ganancia(pedido.subtotal, pedido.costo);
  const tieneCostos = pedido.renglones.some((r) => r.costo_unitario !== null);
  const telefono = pedido.cliente.telefono;
  const opcionesMensaje = { sinCostoEnvio: !pagaEnvio(pedido.cliente.tipo) };
  const detalle = telefono
    ? resumenParaCliente(
        pedido.cliente.nombre,
        pedido,
        ajustes.datos_transferencia,
        opcionesMensaje,
      )
    : null;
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

      {cerrado && bloqueado ? (
        <div role="status" className="space-y-3 rounded-xl bg-marca-50 p-4 text-marca-800">
          <p className="font-medium">🔒 Precios cerrados. Ahora mandale el detalle al cliente.</p>
          {detalle ? (
            <EnlaceWhatsApp
              telefono={telefono!}
              mensaje={detalle}
              className="flex items-center justify-center rounded-lg bg-[#25D366] px-4 py-3 font-medium text-white hover:brightness-95"
            >
              Enviar detalle por WhatsApp
            </EnlaceWhatsApp>
          ) : (
            <p className="text-sm">El cliente no tiene WhatsApp cargado.</p>
          )}
          {!ajustes.datos_transferencia ? (
            <p className="text-sm">
              Tip: cargá tus datos de transferencia en{" "}
              <Link href="/ajustes" className="underline">
                Ajustes
              </Link>{" "}
              para que vayan en el detalle.
            </p>
          ) : null}
        </div>
      ) : null}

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
          <span className="flex flex-col items-end gap-1">
            <EtiquetaEstado estado={pedido.estado} />
            {bloqueado ? (
              <span className="rounded-full bg-stone-800 px-2 py-0.5 text-xs font-medium text-white">
                🔒 Precios cerrados
              </span>
            ) : !anulado ? (
              <span className="text-xs text-stone-500">Precios estimados</span>
            ) : null}
          </span>
        </div>

        <ul className="mt-5 divide-y divide-stone-100 text-sm">
          {pedido.renglones.map((r) => (
            <li key={r.id} className="flex justify-between gap-3 py-2">
              <span>
                {mostrarCantidad(r.cantidad)} {r.unidad} · {r.descripcion}
                <span className="block text-stone-500 tabular-nums">
                  x {formatearGs(r.precio_unitario)}
                  {r.costo_unitario !== null ? ` · costo ${formatearGs(r.costo_unitario)}` : ""}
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

        {tieneCostos ? (
          <div className="mt-4 space-y-1 rounded-lg bg-stone-50 p-3 text-sm tabular-nums">
            <p className="flex justify-between">
              <span>Costo Juanca</span>
              <span>{formatearGs(pedido.costo)}</span>
            </p>
            <p className="flex justify-between font-medium">
              <span>Ganancia en productos</span>
              <span className={g.monto < 0 ? "text-red-700" : "text-marca-800"}>
                {formatearGs(g.monto)}
                {g.porcentaje !== null ? ` (${String(g.porcentaje).replace(".", ",")} %)` : ""}
              </span>
            </p>
            {!pedido.costo_completo ? (
              <p className="text-amber-800">Faltan costos de algunos productos.</p>
            ) : null}
          </div>
        ) : null}

        {pedido.motivo_reapertura && !bloqueado ? (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm">
            Reabierto. Motivo: {pedido.motivo_reapertura}
          </p>
        ) : null}

        {pedido.notas ? (
          <p className="mt-4 rounded-lg bg-stone-50 p-3 text-sm">📝 {pedido.notas}</p>
        ) : null}
        {pedido.estado === "anulado" ? (
          <p className="mt-4 rounded-lg bg-stone-100 p-3 text-sm">
            <strong>Anulado.</strong> Motivo: {pedido.motivo_anulacion}
          </p>
        ) : null}
      </div>

      {!anulado && proximo && puedeAvanzar ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <BotonEstado
            accion={cambiarEstado.bind(null, id, proximo)}
            texto={proximo === "confirmado" ? "Confirmar pedido" : "Marcar entregado"}
          />
          {pedido.estado === "tomado" && permisos.has("pedidos.entregar") ? (
            <BotonEstado
              accion={cambiarEstado.bind(null, id, "entregado")}
              texto="Marcar entregado"
            />
          ) : null}
        </div>
      ) : null}

      {editable && puedeCorregir ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href={`/pedidos/${id}/costos`}
            className="flex-1 rounded-lg px-4 py-3 text-center font-medium text-marca-700 ring-1 ring-marca-600 hover:bg-marca-50"
          >
            Costos de Juanca y precios
          </Link>
          <Link
            href={`/pedidos/${id}/editar`}
            className="flex-1 rounded-lg px-4 py-3 text-center font-medium text-marca-700 ring-1 ring-marca-600 hover:bg-marca-50"
          >
            Modificar productos
          </Link>
        </div>
      ) : null}

      {editable && permisos.has("pedidos.cerrar") ? (
        <BotonEstado
          accion={cerrarPedido.bind(null, id)}
          texto="🔒 Cerrar precios y enviar detalle"
        />
      ) : null}

      {bloqueado && detalle && !cerrado ? (
        <EnlaceWhatsApp
          telefono={telefono!}
          mensaje={detalle}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 font-medium text-white hover:brightness-95"
        >
          Reenviar detalle por WhatsApp
        </EnlaceWhatsApp>
      ) : null}

      {editable && telefono ? (
        <EnlaceWhatsApp
          telefono={telefono}
          mensaje={resumenParaCliente(pedido.cliente.nombre, pedido, null, opcionesMensaje)}
          className="flex items-center justify-center gap-2 rounded-lg px-4 py-3 font-medium text-[#128C7E] ring-1 ring-[#25D366] hover:bg-green-50"
        >
          Mandar el pedido (precios estimados) por WhatsApp
        </EnlaceWhatsApp>
      ) : null}

      {bloqueado && permisos.has("facturas.ver") ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 text-sm ring-1 ring-stone-200">
          {factura ? (
            <>
              <span>
                🧾 Factura <strong>{factura.numero}</strong>
              </span>
              <Link href={`/facturas/${factura.id}`} className="text-marca-700 underline">
                Ver y compartir
              </Link>
            </>
          ) : (
            <>
              <span className="text-stone-600">Sin factura guardada.</span>
              {permisos.has("facturas.registrar") ? (
                <Link
                  href={`/facturas/nueva?pedido=${pedido.id}`}
                  className="rounded-lg border border-stone-300 px-3 py-2 hover:bg-stone-50"
                >
                  Guardar factura
                </Link>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {bloqueado && permisos.has("pedidos.reabrir") ? (
        <ReabrirPedido accion={reabrirPedido.bind(null, id)} />
      ) : null}

      {pedido.estado !== "anulado" && permisos.has("pedidos.anular") ? (
        <AnularPedido accion={cambiarEstado.bind(null, id, "anulado")} />
      ) : null}
    </div>
  );
}
