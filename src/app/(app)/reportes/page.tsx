import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs, sumarGs } from "@/lib/dinero";
import { formatearFecha, hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { datosInicio } from "@/modules/inicio/queries";
import { listarSaldos } from "@/modules/cobros/queries";
import { cuentaProveedores, listarEgresos } from "@/modules/gastos/queries";
import { deudaProveedores, resumenEgresos } from "@/modules/gastos/rules";
import { situacionCobro } from "@/modules/cobros/rules";
import {
  inicioMes,
  inicioSemana,
  masVendidos,
  resumenGanancia,
  resumenVentas,
  sumarDias,
} from "@/modules/inicio/rules";

export const metadata: Metadata = { title: "Resumen" };

/** Resumen del negocio: ventas, ganancia, gastos, lo más vendido y a quién cobrarle. */
export default async function Resumen() {
  const hoy = hoyEnParaguay();
  const desdeMes = inicioMes(hoy);
  const desdeSemana = inicioSemana(hoy);
  const desdeVentas = desdeSemana < desdeMes ? desdeSemana : desdeMes;
  const [permisos, datos, todosLosSaldos, todosLosEgresos, todaLaCuentaProv] = await Promise.all([
    permisosActuales(),
    datosInicio(hoy, desdeVentas, desdeMes, sumarDias(hoy, 1)),
    listarSaldos().catch(() => null),
    listarEgresos({ desde: desdeMes }).catch(() => null),
    cuentaProveedores().catch(() => null),
  ]);
  const saldos = permisos.has("cobros.ver") ? todosLosSaldos : null;
  const verGastos = permisos.has("gastos.ver");
  const egresos = verGastos ? (todosLosEgresos ?? []) : [];
  const cuentaProv = verGastos ? todaLaCuentaProv : null;

  const ventasHoy = resumenVentas(datos.entregados, hoy);
  const ventasSemana = resumenVentas(datos.entregados, desdeSemana);
  const ventasMes = resumenVentas(datos.entregados, desdeMes);
  const gananciaMes = resumenGanancia(datos.entregados, desdeMes);
  const gastosMes = resumenEgresos(egresos, desdeMes);
  const resultadoMes = gananciaMes.ganancia - gastosMes.operativos;
  const deudaJuanca = cuentaProv ? deudaProveedores(cuentaProv.costo, cuentaProv.pagado) : 0;
  const top = masVendidos(datos.renglones);
  const aCobrar = (saldos ?? []).filter(
    (s) => situacionCobro(s.saldo, s.pedidos_pendientes, s.entregas_por_ciclo).tipo === "cobrar",
  );

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-3xl">Resumen</h1>
        <p className="text-sm text-stone-600">
          Al {formatearFecha(hoy)}. Cuenta los pedidos con precios cerrados.
        </p>
      </div>

      <section>
        <h2 className="mb-2 text-lg">Ventas</h2>
        <div className="grid grid-cols-3 gap-3">
          {[
            { titulo: "Hoy", r: ventasHoy },
            { titulo: "Esta semana", r: ventasSemana },
            { titulo: "Este mes", r: ventasMes },
          ].map(({ titulo, r }) => (
            <Tarjeta
              key={titulo}
              titulo={titulo}
              valor={formatearGs(r.total)}
              detalle={`${r.cantidad} ${r.cantidad === 1 ? "pedido" : "pedidos"}`}
            />
          ))}
        </div>
        <p className="mt-2 text-sm text-stone-600">
          Ticket promedio del mes: {formatearGs(ventasMes.promedio)}.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg">Resultado del mes</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tarjeta
            titulo="Ganancia en productos"
            valor={formatearGs(gananciaMes.ganancia)}
            detalle={
              gananciaMes.sinCosto > 0
                ? `faltan costos en ${gananciaMes.sinCosto} pedido${gananciaMes.sinCosto > 1 ? "s" : ""}`
                : "venta − costo"
            }
            tono={gananciaMes.ganancia < 0 ? "rojo" : "verde"}
          />
          {verGastos ? (
            <>
              <Tarjeta
                titulo="Gastos"
                valor={formatearGs(gastosMes.operativos)}
                detalle="combustible, bolsas…"
                href="/gastos"
              />
              <Tarjeta
                titulo="Ganancia − gastos"
                valor={formatearGs(resultadoMes)}
                detalle="sin retiros de socio"
                tono={resultadoMes < 0 ? "rojo" : "verde"}
              />
              <Tarjeta
                titulo={deudaJuanca >= 0 ? "Falta pagar a Juanca" : "Adelantado a Juanca"}
                valor={formatearGs(Math.abs(deudaJuanca))}
                detalle="según costos cargados"
                href="/gastos"
                tono={deudaJuanca > 0 ? "citrico" : undefined}
              />
            </>
          ) : null}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 text-lg">Lo más vendido del mes</h2>
          {top.length === 0 ? (
            <Vacio>Todavía no hay pedidos cerrados este mes.</Vacio>
          ) : (
            <ol className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
              {top.map((p, i) => (
                <li key={p.descripcion} className="flex justify-between px-4 py-2.5 text-sm">
                  <span>
                    {i + 1}. {p.descripcion}
                  </span>
                  <span className="tabular-nums">{formatearGs(p.total)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {saldos ? (
          <section>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="text-lg">A quién cobrarle</h2>
              <Link href="/cobros" className="text-sm font-medium text-marca-700 hover:underline">
                Ver cobros
              </Link>
            </div>
            {aCobrar.length === 0 ? (
              <Vacio>Nadie debe nada por ahora. 🎉</Vacio>
            ) : (
              <>
                <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
                  {aCobrar.slice(0, 6).map((c) => (
                    <li key={c.cliente_id}>
                      <Link
                        href={`/cobros/nuevo?cliente=${c.cliente_id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-stone-50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{c.nombre}</span>
                          <span className="block text-sm text-stone-500">
                            {c.pedidos_pendientes} pedido{c.pedidos_pendientes === 1 ? "" : "s"}
                            {c.pendiente_desde
                              ? ` · desde el ${formatearFecha(c.pendiente_desde)}`
                              : ""}
                          </span>
                        </span>
                        <span className="font-medium tabular-nums">{formatearGs(c.saldo)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-stone-600">
                  Total para cobrar:{" "}
                  <strong>{formatearGs(sumarGs(aCobrar.map((c) => c.saldo)))}</strong>
                  {aCobrar.length > 6 ? ` · y ${aCobrar.length - 6} más en Cobros` : ""}
                </p>
              </>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}

function Tarjeta({
  titulo,
  valor,
  detalle,
  href,
  tono,
}: {
  titulo: string;
  valor: string;
  detalle: string;
  href?: string;
  tono?: "verde" | "rojo" | "citrico";
}) {
  const color =
    tono === "rojo" ? "text-red-700" : tono === "verde" ? "text-marca-800" : "text-stone-900";
  const fondo =
    tono === "citrico" ? "bg-citrico-100 ring-citrico-500/40" : "bg-white ring-stone-200";
  const contenido = (
    <>
      <p className="text-xs font-medium text-stone-600">{titulo}</p>
      <p className={`cifra mt-1 truncate text-xl sm:text-2xl ${color}`}>{valor}</p>
      <p className="text-xs text-stone-500">{detalle}</p>
    </>
  );
  const clase = `block rounded-2xl p-3.5 ring-1 ${fondo}`;
  return href ? (
    <Link href={href} className={`${clase} hover:ring-marca-600`}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

function Vacio({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl bg-white px-4 py-5 text-sm text-stone-500 ring-1 ring-stone-200">
      {children}
    </p>
  );
}
