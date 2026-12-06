import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha, hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { inicioMes } from "@/modules/inicio/rules";
import { cuentaProveedores, listarEgresos } from "@/modules/gastos/queries";
import {
  CATEGORIAS,
  deudaProveedores,
  resumenEgresos,
  type Categoria,
} from "@/modules/gastos/rules";

export const metadata: Metadata = { title: "Gastos" };

export default async function PaginaGastos() {
  const permisos = await permisosActuales();
  if (!permisos.has("gastos.ver")) {
    return <p className="text-sm text-stone-600">No tenés permiso para ver los gastos.</p>;
  }
  const hoy = hoyEnParaguay();
  const desde = inicioMes(hoy);
  const [egresos, cuenta] = await Promise.all([
    listarEgresos({ limite: 500 }),
    cuentaProveedores(),
  ]);
  const mes = resumenEgresos(egresos, desde);
  const deuda = deudaProveedores(cuenta.costo, cuenta.pagado);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Gastos</h1>
        {permisos.has("gastos.registrar") ? (
          <Link
            href="/gastos/nuevo"
            className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800"
          >
            + Registrar gasto
          </Link>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <p className="text-sm text-stone-500">Gastos del negocio este mes</p>
          <p className="text-2xl font-semibold tabular-nums">{formatearGs(mes.operativos)}</p>
          <p className="text-xs text-stone-500">Sin contar pagos a Juanca ni retiros</p>
        </div>
        <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <p className="text-sm text-stone-500">
            {deuda >= 0 ? "Falta pagar a proveedores" : "Adelantado a proveedores"}
          </p>
          <p className="text-2xl font-semibold tabular-nums">{formatearGs(Math.abs(deuda))}</p>
          <p className="text-xs text-stone-500">
            Costo de pedidos cerrados {formatearGs(cuenta.costo)} · pagado{" "}
            {formatearGs(cuenta.pagado)}
          </p>
          {permisos.has("gastos.registrar") && deuda > 0 ? (
            <Link
              href={`/gastos/nuevo?categoria=proveedor&monto=${deuda}`}
              className="mt-2 inline-block text-sm font-medium text-marca-700 hover:underline"
            >
              Registrar pago a Juanca
            </Link>
          ) : null}
        </div>
      </div>

      <section>
        <h2 className="mb-2 font-medium">Este mes por tipo</h2>
        <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
          {(Object.keys(CATEGORIAS) as Categoria[]).map((c) => (
            <li key={c} className="flex justify-between px-4 py-2.5 text-sm">
              <span>
                {CATEGORIAS[c].emoji} {CATEGORIAS[c].nombre}
              </span>
              <span className="tabular-nums">{formatearGs(mes.porCategoria[c])}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 font-medium text-stone-500">Últimos movimientos</h2>
        {egresos.length === 0 ? (
          <p className="rounded-xl bg-white p-4 text-sm text-stone-500 ring-1 ring-stone-200">
            Todavía no hay gastos cargados.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {egresos.slice(0, 40).map((e) => (
              <li key={e.id}>
                <Link
                  href={`/gastos/${e.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-stone-50"
                >
                  <span>
                    <span className={e.estado === "anulado" ? "line-through" : "font-medium"}>
                      {CATEGORIAS[e.categoria].emoji}{" "}
                      {e.proveedor?.nombre ?? e.descripcion ?? CATEGORIAS[e.categoria].nombre}
                    </span>
                    <span className="block text-xs text-stone-500">
                      {e.numero} · {formatearFecha(e.fecha)} · {CATEGORIAS[e.categoria].nombre}
                      {e.comprobante ? " · 📎" : ""}
                      {e.estado === "anulado" ? " · Anulado" : ""}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatearGs(e.monto)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
