import type { Metadata } from "next";
import Link from "next/link";
import { hoyEnParaguay, formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { listarPedidos } from "@/modules/pedidos/queries";
import { ListaPedidos } from "@/modules/pedidos/components/TarjetaPedido";

export const metadata: Metadata = { title: "Pedidos" };

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export default async function PaginaPedidos() {
  const hoy = hoyEnParaguay();
  const manana = sumarDias(hoy, 1);
  const [pendientesHoy, proximos, atrasados, recientes, permisos] = await Promise.all([
    listarPedidos({ entregaDesde: hoy, entregaHasta: hoy, estados: ["tomado", "confirmado"] }),
    listarPedidos({ entregaDesde: manana, estados: ["tomado", "confirmado"] }),
    listarPedidos({ entregaHasta: sumarDias(hoy, -1), estados: ["tomado", "confirmado"] }),
    listarPedidos({ estados: ["entregado", "anulado"], orden: "recientes", limite: 15 }),
    permisosActuales(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Pedidos</h1>
        <div className="flex flex-wrap justify-end gap-2">
          <Link
            href="/pedidos/detalles"
            className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-stone-50"
          >
            Enviar detalles
          </Link>
          <Link
            href="/pedidos/fijos"
            className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-stone-50"
          >
            Empresas
          </Link>
          {permisos.has("pedidos.cerrar") ? (
            <Link
              href="/pedidos/resultado"
              className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-stone-50"
            >
              Resultado
            </Link>
          ) : null}
          {permisos.has("pedidos.crear") ? (
            <Link
              href="/pedidos/nuevo"
              className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800"
            >
              + Nuevo pedido
            </Link>
          ) : null}
        </div>
      </div>

      {atrasados.length > 0 ? (
        <section>
          <h2 className="mb-2 font-medium text-naranja-600">Atrasados sin entregar</h2>
          <ListaPedidos pedidos={atrasados} vacio="" />
        </section>
      ) : null}

      <section>
        <h2 className="mb-2 font-medium">Para entregar hoy · {formatearFecha(hoy)}</h2>
        <ListaPedidos pedidos={pendientesHoy} vacio="No hay pedidos pendientes para hoy." />
      </section>

      <section>
        <h2 className="mb-2 font-medium">Próximos</h2>
        <ListaPedidos pedidos={proximos} vacio="No hay pedidos para los próximos días." />
      </section>

      <section>
        <h2 className="mb-2 font-medium text-stone-500">Últimos entregados y anulados</h2>
        <ListaPedidos pedidos={recientes} vacio="Todavía no hay pedidos cerrados." />
      </section>
    </div>
  );
}
