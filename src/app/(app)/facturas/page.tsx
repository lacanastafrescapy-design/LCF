import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { listarFacturas, pedidosSinFactura } from "@/modules/facturas/queries";

export const metadata: Metadata = { title: "Facturas" };

type Props = { searchParams: Promise<{ cliente?: string }> };

export default async function PaginaFacturas({ searchParams }: Props) {
  const { cliente } = await searchParams;
  const permisos = await permisosActuales();
  if (!permisos.has("facturas.ver")) {
    return <p className="text-sm text-stone-600">No tenés permiso para ver las facturas.</p>;
  }
  const clienteId = cliente && /^[0-9a-f-]{36}$/i.test(cliente) ? cliente : undefined;
  const [facturas, sinFactura] = await Promise.all([
    listarFacturas({ clienteId, limite: 100 }),
    clienteId ? Promise.resolve([]) : pedidosSinFactura(),
  ]);
  const puedeGuardar = permisos.has("facturas.registrar");

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Facturas</h1>
        <p className="text-sm text-stone-600">
          Emitís la factura en el sistema gratuito de la DNIT (e-Kuatia&apos;i) y acá guardás el
          número y el PDF. Quedan por cliente con el nombre &quot;DD.MM NOMBRE.pdf&quot;.
        </p>
        <div className="flex flex-wrap gap-4 text-sm">
          <a
            href="https://ekuatia.set.gov.py/ekuatiai/emitir"
            target="_blank"
            rel="noopener noreferrer"
            className="text-marca-700 underline"
          >
            Abrir e-Kuatia&apos;i
          </a>
          <Link href="/facturas/marcador" className="text-marca-700 underline">
            Marcador &quot;LCF Facturar&quot; (llena la factura y guarda el PDF en Drive)
          </Link>
        </div>
      </div>

      {!clienteId ? (
        <section>
          <h2 className="mb-2 font-medium">Pedidos cerrados sin factura ({sinFactura.length})</h2>
          {sinFactura.length === 0 ? (
            <p className="rounded-xl bg-white p-4 text-sm text-stone-500 ring-1 ring-stone-200">
              Todos los pedidos cerrados tienen factura. 👏
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
              {sinFactura.slice(0, 40).map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <span>
                    <span className="font-medium">{p.cliente.nombre}</span>
                    {p.cliente.requiere_factura ? (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                        Pide factura
                      </span>
                    ) : null}
                    <span className="block text-xs text-stone-500">
                      {p.numero} · {formatearFecha(p.fecha_entrega)} · {formatearGs(p.total)}
                    </span>
                  </span>
                  {puedeGuardar ? (
                    <Link
                      href={`/facturas/nueva?pedido=${p.id}`}
                      className="shrink-0 rounded-lg border border-stone-300 px-3 py-2 hover:bg-stone-50"
                    >
                      Guardar factura
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section>
        <h2 className="mb-2 font-medium text-stone-500">
          {clienteId ? "Facturas del cliente" : "Últimas facturas"}
        </h2>
        {facturas.length === 0 ? (
          <p className="rounded-xl bg-white p-4 text-sm text-stone-500 ring-1 ring-stone-200">
            Todavía no hay facturas guardadas.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {facturas.map((f) => (
              <li key={f.id}>
                <Link
                  href={`/facturas/${f.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-stone-50"
                >
                  <span>
                    <span className={f.estado === "anulada" ? "line-through" : "font-medium"}>
                      {f.cliente.nombre}
                    </span>
                    <span className="block text-xs text-stone-500">
                      {f.numero} · {formatearFecha(f.fecha)}
                      {f.con_nombre ? "" : " · sin nombre"}
                      {f.pdf ? " · 📄" : " · falta PDF"}
                      {f.estado === "anulada" ? " · Anulada" : ""}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatearGs(f.monto)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
