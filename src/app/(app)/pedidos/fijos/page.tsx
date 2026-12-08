import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { esFechaISO, formatearFechaConDia, hoyEnParaguay, horaEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { proximaFechaReparto } from "@/modules/proveedores/rules";
import { empresasFijasDelDia } from "@/modules/pedidos/queries";
import { CrearFijos } from "@/modules/pedidos/components/CrearFijos";

export const metadata: Metadata = { title: "Pedidos fijos de empresas" };

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

type Props = { searchParams: Promise<{ fecha?: string }> };

export default async function PaginaFijos({ searchParams }: Props) {
  const { fecha: pedida } = await searchParams;
  const [permisos, ajustes] = await Promise.all([permisosActuales(), obtenerAjustes()]);
  const hoy = hoyEnParaguay();
  const fecha =
    pedida && esFechaISO(pedida)
      ? pedida
      : proximaFechaReparto(hoy, horaEnParaguay(), ajustes.hora_corte, ajustes.dias_reparto);
  const empresas = await empresasFijasDelDia(fecha);
  const faltan = empresas.filter((e) => !e.pedido);
  const total = empresas.reduce((s, e) => s + (e.presupuesto_fijo ?? 0), 0);
  const puedeCrear = permisos.has("pedidos.crear") && fecha >= hoy;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/pedidos" className="text-sm text-stone-500 hover:underline">
        ← Pedidos
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pedidos fijos de empresas</h1>
        <p className="text-sm text-stone-600">
          Las empresas con presupuesto fijo, según los días de pedido de su ficha. Se crea un pedido
          por empresa con su monto; después le cargás el costo de Juanca y lo cerrás como siempre.
        </p>
      </div>

      <nav className="flex items-center justify-between gap-2 rounded-xl bg-white p-2 ring-1 ring-stone-200">
        <Link
          href={`/pedidos/fijos?fecha=${sumarDias(fecha, -1)}`}
          className="rounded-lg px-3 py-2 text-sm hover:bg-stone-100"
          aria-label="Día anterior"
        >
          ←
        </Link>
        <span className="text-sm font-medium">Entrega {formatearFechaConDia(fecha)}</span>
        <Link
          href={`/pedidos/fijos?fecha=${sumarDias(fecha, 1)}`}
          className="rounded-lg px-3 py-2 text-sm hover:bg-stone-100"
          aria-label="Día siguiente"
        >
          →
        </Link>
      </nav>

      {empresas.length === 0 ? (
        <p className="rounded-xl bg-white p-5 text-sm text-stone-600 ring-1 ring-stone-200">
          Ninguna empresa recibe ese día. Los días y el monto se cargan en la ficha de cada cliente
          (Editar → Días de pedido y Presupuesto fijo).
        </p>
      ) : (
        <section className="rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
          <ul className="divide-y divide-stone-100">
            {empresas.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <Link href={`/clientes/${e.id}`} className="font-medium hover:underline">
                    {e.nombre}
                  </Link>
                  <p className="text-stone-500">{formatearGs(e.presupuesto_fijo ?? 0)}</p>
                </div>
                {e.pedido ? (
                  <Link
                    href={`/pedidos/${e.pedido.id}`}
                    className="rounded-full bg-marca-50 px-3 py-1 text-xs font-medium text-marca-800 hover:underline"
                  >
                    ✓ {e.pedido.numero}
                  </Link>
                ) : (
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
                    Falta crear
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-stone-200 px-4 py-3 text-sm font-medium">
            <span>Total del día</span>
            <span>{formatearGs(total)}</span>
          </p>
        </section>
      )}

      {puedeCrear && empresas.length > 0 ? (
        <CrearFijos fecha={fecha} cantidad={faltan.length} />
      ) : null}
    </div>
  );
}
