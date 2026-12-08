import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import {
  esFechaOperacionValida,
  formatearFechaConDia,
  horaEnParaguay,
  hoyEnParaguay,
} from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { mostrarTelefono } from "@/modules/clientes/rules";
import { mostrarCantidad } from "@/modules/pedidos/rules";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import {
  listarPedidosProveedor,
  listarProveedores,
  pendientesDeEnviar,
} from "@/modules/proveedores/queries";
import {
  consolidar,
  minutosParaCorte,
  porCliente,
  proximaFechaReparto,
} from "@/modules/proveedores/rules";
import { armarPedidoProveedor, crearProveedor } from "@/modules/proveedores/actions";
import { BotonArmar, FormularioProveedor } from "@/modules/proveedores/components/Formularios";

export const metadata: Metadata = { title: "Compras y proveedores" };

type Props = { searchParams: Promise<{ fecha?: string; proveedor?: string }> };

export default async function PaginaCompras({ searchParams }: Props) {
  const { fecha: pedida, proveedor: proveedorGuardado } = await searchParams;
  const [permisos, ajustes] = await Promise.all([permisosActuales(), obtenerAjustes()]);
  if (!permisos.has("proveedores.ver")) {
    return <p className="text-sm text-stone-600">No tenés acceso a compras.</p>;
  }
  const hoy = hoyEnParaguay();
  const hora = horaEnParaguay();
  // Antes del corte se arma lo de mañana; el valor por defecto es el próximo día de reparto
  // contando desde ahora mismo (si ya pasó el corte, igual se ve la fecha de mañana).
  const sugerida = proximaFechaReparto(hoy, "00:00", ajustes.hora_corte, ajustes.dias_reparto);
  const fecha = pedida && esFechaOperacionValida(pedida) ? pedida : sugerida;
  const [pendientes, proveedores, enviados] = await Promise.all([
    pendientesDeEnviar(fecha),
    listarProveedores(),
    listarPedidosProveedor(),
  ]);
  const activos = proveedores.filter((p) => p.activo);
  const faltan = minutosParaCorte(hora, ajustes.hora_corte);
  const total = consolidar(pendientes.renglones);
  const clientes = porCliente(pendientes.renglones);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pedido al proveedor</h1>
        <p className="text-sm text-stone-600">
          Corte a las {ajustes.hora_corte}
          {faltan > 0
            ? ` · faltan ${Math.floor(faltan / 60)} h ${faltan % 60} min`
            : " · ya pasó el corte de hoy"}
        </p>
        {permisos.has("gastos.registrar") ? (
          <Link
            href="/gastos/nuevo?categoria=proveedor"
            className="mt-2 inline-block text-sm font-medium text-marca-700 hover:underline"
          >
            Registrar un pago a Juanca →
          </Link>
        ) : null}
      </div>

      {proveedorGuardado ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          Proveedor guardado.
        </p>
      ) : null}

      <form className="flex items-end gap-2">
        <label className="block flex-1 text-sm font-medium">
          Entrega del día
          <input
            type="date"
            name="fecha"
            defaultValue={fecha}
            className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base"
          />
        </label>
        <button
          type="submit"
          className="rounded-lg bg-stone-800 px-4 py-3 text-sm font-medium text-white"
        >
          Ver
        </button>
      </form>

      <section className="space-y-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
        <h2 className="font-medium">
          Para el {formatearFechaConDia(fecha)} · {pendientes.pedidos} pedido
          {pendientes.pedidos === 1 ? "" : "s"} sin enviar
        </h2>
        {total.length === 0 ? (
          <p className="text-sm text-stone-500">No hay pedidos nuevos para esa fecha.</p>
        ) : (
          <>
            <ul className="divide-y divide-stone-100 text-sm">
              {total.map((t) => (
                <li key={`${t.descripcion}|${t.unidad}`} className="flex justify-between py-1.5">
                  <span>{t.descripcion}</span>
                  <span className="font-medium tabular-nums">
                    {mostrarCantidad(t.cantidad)} {t.unidad}
                  </span>
                </li>
              ))}
            </ul>
            <details className="text-sm">
              <summary className="cursor-pointer text-marca-700">Ver por cliente</summary>
              <ul className="mt-2 space-y-2">
                {clientes.map((c) => (
                  <li key={c.cliente}>
                    <strong>{c.cliente}</strong>:{" "}
                    {c.lista
                      .map((r) => `${r.descripcion} ${mostrarCantidad(r.cantidad)} ${r.unidad}`)
                      .join(", ")}
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
        {permisos.has("proveedores.pedir") && activos.length > 0 ? (
          <BotonArmar
            accion={armarPedidoProveedor}
            clave={randomUUID()}
            fecha={fecha}
            proveedores={activos.map((p) => ({ id: p.id, nombre: p.nombre }))}
            pedidos={pendientes.pedidos}
          />
        ) : activos.length === 0 ? (
          <p className="text-sm text-amber-800">Primero cargá a tu proveedor acá abajo.</p>
        ) : null}
      </section>

      {enviados.length > 0 ? (
        <section>
          <h2 className="mb-2 font-medium">Pedidos enviados</h2>
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
            {enviados.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/compras/${e.id}`}
                  className="flex justify-between px-4 py-3 hover:bg-stone-50"
                >
                  <span>
                    <span className="block font-medium">{e.proveedor.nombre}</span>
                    <span className="block text-sm text-stone-500">
                      {e.numero} · para el {formatearFechaConDia(e.fecha_entrega)}
                    </span>
                  </span>
                  <span className="text-sm text-stone-500">
                    {e.estado === "anulado" ? "Anulado" : "Enviado"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-medium">Proveedores</h2>
        {proveedores.length > 0 ? (
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200 text-sm">
            {proveedores.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <span className="font-medium">{p.nombre}</span>
                <span className="text-stone-500">
                  {" "}
                  · {p.numero}
                  {p.telefono ? ` · ${mostrarTelefono(p.telefono)}` : ""}
                  {p.activo ? "" : " · desactivado"}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {permisos.has("proveedores.editar") ? (
          <FormularioProveedor accion={crearProveedor} clave={randomUUID()} />
        ) : null}
      </section>
    </div>
  );
}
