import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { esFechaISO, formatearFechaConDia, hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { CopiarYCompartir } from "@/components/CopiarYCompartir";
import { pedidosDelDia } from "@/modules/pedidos/queries";
import { mensajeResultado, resultadoDelDia } from "@/modules/pedidos/rules";

export const metadata: Metadata = { title: "Resultado del día" };

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

type Props = { searchParams: Promise<{ fecha?: string }> };

export default async function PaginaResultado({ searchParams }: Props) {
  const { fecha: pedida } = await searchParams;
  const permisos = await permisosActuales();
  if (!permisos.has("pedidos.cerrar")) {
    return <p className="text-sm text-stone-600">No tenés permiso para ver los resultados.</p>;
  }
  const fecha = pedida && esFechaISO(pedida) ? pedida : hoyEnParaguay();
  const pedidos = await pedidosDelDia(fecha);
  const r = resultadoDelDia(pedidos);
  const mensaje = mensajeResultado(fecha, r);
  const cerrados = pedidos.filter((p) => p.cerrado_en !== null);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/pedidos" className="text-sm text-stone-500 hover:underline">
        ← Pedidos
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Resultado del día</h1>
        <p className="text-sm text-stone-600">
          Venta de productos menos el costo de Juanca, y la mitad para cada uno (como el reparto de
          los martes). Solo cuentan los pedidos con precios cerrados.
        </p>
      </div>

      <nav className="flex items-center justify-between gap-2 rounded-xl bg-white p-2 ring-1 ring-stone-200">
        <Link
          href={`/pedidos/resultado?fecha=${sumarDias(fecha, -1)}`}
          className="rounded-lg px-3 py-2 text-sm hover:bg-stone-100"
          aria-label="Día anterior"
        >
          ←
        </Link>
        <span className="text-sm font-medium">Entrega {formatearFechaConDia(fecha)}</span>
        <Link
          href={`/pedidos/resultado?fecha=${sumarDias(fecha, 1)}`}
          className="rounded-lg px-3 py-2 text-sm hover:bg-stone-100"
          aria-label="Día siguiente"
        >
          →
        </Link>
      </nav>

      {r.sinCerrar > 0 || r.sinCosto > 0 ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {r.sinCerrar > 0
            ? `${r.sinCerrar} pedido${r.sinCerrar === 1 ? "" : "s"} sin cerrar no cuenta${r.sinCerrar === 1 ? "" : "n"}. `
            : ""}
          {r.sinCosto > 0
            ? `${r.sinCosto} pedido${r.sinCosto === 1 ? "" : "s"} con costos incompletos.`
            : ""}{" "}
          <Link href={`/pedidos/detalles?fecha=${fecha}`} className="underline">
            Ver pedidos del día
          </Link>
        </p>
      ) : null}

      <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt>Venta ({r.cerrados} pedidos)</dt>
            <dd className="tabular-nums">{formatearGs(r.venta)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Costo Juanca</dt>
            <dd className="tabular-nums">− {formatearGs(r.costo)}</dd>
          </div>
          <div className="flex justify-between border-t border-stone-100 pt-1 text-base font-semibold">
            <dt>Ganancia</dt>
            <dd className="tabular-nums">{formatearGs(r.ganancia)}</dd>
          </div>
          <div className="flex justify-between text-lg font-semibold text-marca-800">
            <dt>Mitad para cada uno</dt>
            <dd className="tabular-nums">{formatearGs(r.mitad)}</dd>
          </div>
          {r.envios > 0 ? (
            <p className="pt-1 text-xs text-stone-500">
              Envíos cobrados aparte: {formatearGs(r.envios)} (no entran en la ganancia).
            </p>
          ) : null}
        </dl>
      </section>

      <section className="space-y-2">
        <pre className="rounded-xl bg-stone-50 p-4 text-sm whitespace-pre-wrap ring-1 ring-stone-200">
          {mensaje}
        </pre>
        <CopiarYCompartir texto={mensaje} />
        {permisos.has("gastos.registrar") && r.mitad > 0 ? (
          <Link
            href={`/gastos/nuevo?categoria=colaboradores&monto=${r.mitad}`}
            className="inline-block text-sm text-marca-700 underline"
          >
            Registrar el pago de la mitad
          </Link>
        ) : null}
      </section>

      {cerrados.length > 0 ? (
        <section>
          <h2 className="mb-2 font-medium text-stone-500">Por pedido</h2>
          <ul className="divide-y divide-stone-100 rounded-xl bg-white text-sm ring-1 ring-stone-200">
            {cerrados.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 px-4 py-2.5">
                <Link href={`/pedidos/${p.id}`} className="hover:underline">
                  {p.cliente.nombre}
                </Link>
                <span className="text-right tabular-nums">
                  {formatearGs(p.subtotal)}
                  <span className="block text-xs text-stone-500">
                    costo {formatearGs(p.costo)} · gana {formatearGs(p.subtotal - p.costo)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
