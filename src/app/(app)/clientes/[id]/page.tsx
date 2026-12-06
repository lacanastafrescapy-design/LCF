import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { permisosActuales } from "@/lib/sesion";
import { clientesConTelefono, obtenerCliente } from "@/modules/clientes/queries";
import { formatearGs } from "@/lib/dinero";
import { TIPOS_CLIENTE, mostrarDias, mostrarTelefono } from "@/modules/clientes/rules";
import { desactivarCliente, reactivarCliente } from "@/modules/clientes/actions";
import { BotonWhatsApp } from "@/modules/clientes/components/BotonWhatsApp";
import { FormularioBaja } from "@/components/FormularioBaja";
import { formatearFecha } from "@/lib/fechas";
import { listarCobros, pedidosPendientes, saldoDeCliente } from "@/modules/cobros/queries";
import { MEDIOS, situacionCobro, textoSituacion } from "@/modules/cobros/rules";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string; guardado?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cliente = await obtenerCliente((await params).id);
  return { title: cliente?.nombre ?? "Cliente" };
}

export default async function PaginaCliente({ params, searchParams }: Props) {
  const { id } = await params;
  const { nuevo, guardado } = await searchParams;
  const [cliente, permisos] = await Promise.all([obtenerCliente(id), permisosActuales()]);
  if (!cliente) notFound();
  const verCobros = permisos.has("cobros.ver");
  const [mismoTelefono, saldo, pendientes, cobros] = await Promise.all([
    cliente.telefono ? clientesConTelefono(cliente.telefono, id) : Promise.resolve([]),
    verCobros ? saldoDeCliente(id) : Promise.resolve(null),
    verCobros ? pedidosPendientes(id) : Promise.resolve([]),
    verCobros ? listarCobros({ clienteId: id, limite: 5 }) : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/clientes" className="text-sm text-stone-500 hover:underline">
        ← Clientes
      </Link>

      {nuevo || guardado ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          {nuevo ? "Cliente guardado." : "Cambios guardados."}
        </p>
      ) : null}

      {mismoTelefono.length > 0 ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Ojo: {mismoTelefono.map((c) => `${c.nombre} (${c.numero})`).join(", ")} tiene el mismo
          celular. Revisá que no esté repetido.
        </p>
      ) : null}

      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{cliente.nombre}</h1>
            <p className="text-sm text-stone-500">
              {cliente.numero} · {TIPOS_CLIENTE[cliente.tipo]}
              {cliente.activo ? null : (
                <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-xs">Inactivo</span>
              )}
            </p>
          </div>
          {permisos.has("clientes.editar") ? (
            <Link
              href={`/clientes/${id}/editar`}
              className="rounded-lg px-3 py-2 text-sm font-medium text-marca-700 ring-1 ring-marca-600 hover:bg-marca-50"
            >
              Editar
            </Link>
          ) : null}
        </div>

        {cliente.telefono && cliente.activo ? (
          <div className="mt-4">
            <BotonWhatsApp telefono={cliente.telefono} nombre={cliente.nombre} />
          </div>
        ) : null}

        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <Dato
            titulo="Celular"
            valor={cliente.telefono ? mostrarTelefono(cliente.telefono) : null}
          />
          <Dato titulo="Zona" valor={cliente.zona} />
          <Dato titulo="Días de pedido" valor={mostrarDias(cliente.dias_pedido ?? [])} />
          <Dato
            titulo="Presupuesto fijo"
            valor={
              cliente.presupuesto_fijo
                ? `${formatearGs(Number(cliente.presupuesto_fijo))} por entrega`
                : null
            }
          />
          <Dato
            titulo="Se cobra"
            valor={
              cliente.entregas_por_ciclo && cliente.entregas_por_ciclo > 1
                ? `Cada ${cliente.entregas_por_ciclo} entregas`
                : null
            }
          />
          <Dato titulo="Dirección" valor={cliente.direccion} />
          <Dato
            titulo="Ubicación"
            valor={
              cliente.ubicacion_url ? (
                <a
                  href={cliente.ubicacion_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-marca-700 underline"
                >
                  Abrir en el mapa
                </a>
              ) : null
            }
          />
          <Dato
            titulo="Factura"
            valor={
              cliente.requiere_factura
                ? `Sí · ${cliente.razon_social ?? cliente.nombre} · ${cliente.documento}`
                : cliente.documento
                  ? `No pide · RUC/CI ${cliente.documento}`
                  : "No pide"
            }
          />
          <Dato titulo="Notas" valor={cliente.notas} />
        </dl>
      </div>

      {verCobros ? (
        <section className="space-y-3 rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-medium">Cuenta</h2>
              <p className="text-sm text-stone-600">
                {saldo
                  ? textoSituacion(
                      situacionCobro(
                        saldo.saldo,
                        saldo.pedidos_pendientes,
                        saldo.entregas_por_ciclo,
                      ),
                    )
                  : "Sin pedidos cerrados ni cobros todavía."}
              </p>
            </div>
            {permisos.has("cobros.registrar") ? (
              <Link
                href={`/cobros/nuevo?cliente=${id}`}
                className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800"
              >
                Registrar cobro
              </Link>
            ) : null}
          </div>
          {pendientes.length > 0 ? (
            <ul className="divide-y divide-stone-100 text-sm">
              {pendientes.map((p) => (
                <li key={p.pedido_id} className="flex justify-between gap-3 py-1.5">
                  <Link href={`/pedidos/${p.pedido_id}`} className="hover:underline">
                    {p.numero} · {formatearFecha(p.fecha_entrega)}
                  </Link>
                  <span className="tabular-nums">
                    {formatearGs(p.pendiente)}
                    {p.cubierto > 0 ? (
                      <span className="text-stone-500"> de {formatearGs(p.total)}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {permisos.has("facturas.ver") ? (
            <Link
              href={`/facturas?cliente=${id}`}
              className="inline-block text-sm text-marca-700 underline"
            >
              Ver sus facturas
            </Link>
          ) : null}
          {cobros.length > 0 ? (
            <div>
              <h3 className="text-sm text-stone-500">Últimos cobros</h3>
              <ul className="divide-y divide-stone-100 text-sm">
                {cobros.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/cobros/${c.id}`}
                      className="flex justify-between gap-3 py-1.5 hover:underline"
                    >
                      <span className={c.estado === "anulado" ? "line-through" : ""}>
                        {formatearFecha(c.fecha)} · {MEDIOS[c.medio]}
                      </span>
                      <span className="tabular-nums">{formatearGs(c.monto)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {cliente.activo ? (
        permisos.has("clientes.desactivar") ? (
          <FormularioBaja
            accion={desactivarCliente.bind(null, id)}
            que="cliente"
            ejemplo="Ej.: se mudó, cerró el local"
          />
        ) : null
      ) : (
        <div className="rounded-xl bg-stone-100 p-4 text-sm">
          <p>
            <strong>Inactivo.</strong> Motivo: {cliente.motivo_baja}
          </p>
          {permisos.has("clientes.desactivar") ? (
            <form action={reactivarCliente.bind(null, id)} className="mt-2">
              <button type="submit" className="font-medium text-marca-700 hover:underline">
                Reactivar cliente
              </button>
            </form>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: React.ReactNode }) {
  return (
    <div>
      <dt className="text-stone-500">{titulo}</dt>
      <dd className="mt-0.5">{valor ?? <span className="text-stone-400">—</span>}</dd>
    </div>
  );
}
