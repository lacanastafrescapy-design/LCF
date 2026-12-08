import Link from "next/link";
import { formatearGs, sumarGs } from "@/lib/dinero";
import { formatearFecha, formatearFechaConDia, horaEnParaguay, hoyEnParaguay } from "@/lib/fechas";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { minutosParaCorte, proximaFechaReparto } from "@/modules/proveedores/rules";
import { exigirUsuario, permisosActuales } from "@/lib/sesion";
import { datosInicio } from "@/modules/inicio/queries";
import { listarSaldos } from "@/modules/cobros/queries";
import { cuentaProveedores, listarEgresos } from "@/modules/gastos/queries";
import { deudaProveedores, resumenEgresos } from "@/modules/gastos/rules";
import { situacionCobro } from "@/modules/cobros/rules";
import {
  DIAS_SIN_PEDIDO,
  clientesParaEscribir,
  inicioMes,
  inicioSemana,
  masVendidos,
  resumenGanancia,
  resumenVentas,
  sumarDias,
} from "@/modules/inicio/rules";
import { empresasFijasDelDia } from "@/modules/pedidos/queries";
import { BotonWhatsApp } from "@/modules/clientes/components/BotonWhatsApp";

export default async function Inicio() {
  const hoy = hoyEnParaguay();
  const manana = sumarDias(hoy, 1);
  const desdeMes = inicioMes(hoy);
  const desdeSemana = inicioSemana(hoy);
  const desdeVentas = desdeSemana < desdeMes ? desdeSemana : desdeMes;
  // Todo en paralelo. Los saldos se piden igual y RLS los deja vacíos a quien no puede verlos;
  // solo se muestran con el permiso.
  const [usuario, permisos, datos, ajustes, todosLosSaldos, todosLosEgresos, todaLaCuentaProv] =
    await Promise.all([
      exigirUsuario(),
      permisosActuales(),
      datosInicio(hoy, desdeVentas, desdeMes, manana),
      obtenerAjustes(),
      listarSaldos().catch(() => null),
      listarEgresos({ desde: desdeMes }).catch(() => null),
      cuentaProveedores().catch(() => null),
    ]);
  const saldos = permisos.has("cobros.ver") ? todosLosSaldos : null;
  const verGastos = permisos.has("gastos.ver");
  const egresos = verGastos ? (todosLosEgresos ?? []) : [];
  const cuentaProv = verGastos ? todaLaCuentaProv : null;
  const aCobrar = (saldos ?? []).filter(
    (s) => situacionCobro(s.saldo, s.pedidos_pendientes, s.entregas_por_ciclo).tipo === "cobrar",
  );
  const hora = horaEnParaguay();
  const faltanCorte = minutosParaCorte(hora, ajustes.hora_corte);
  const proximoReparto = proximaFechaReparto(
    hoy,
    "00:00",
    ajustes.hora_corte,
    ajustes.dias_reparto,
  );

  const fijosSinCrear = permisos.has("pedidos.crear")
    ? (await empresasFijasDelDia(proximoReparto).catch(() => [])).filter((e) => !e.pedido)
    : [];

  const paraHoy = datos.pendientes.filter((p) => p.fecha_entrega <= hoy);
  const paraManana = datos.pendientes.filter((p) => p.fecha_entrega === manana);
  const ventasHoy = resumenVentas(datos.entregados, hoy);
  const ventasSemana = resumenVentas(datos.entregados, desdeSemana);
  const ventasMes = resumenVentas(datos.entregados, desdeMes);
  const gananciaMes = resumenGanancia(datos.entregados, desdeMes);
  const gastosMes = resumenEgresos(egresos, desdeMes);
  const resultadoMes = gananciaMes.ganancia - gastosMes.operativos;
  const deudaJuanca = cuentaProv ? deudaProveedores(cuentaProv.costo, cuentaProv.pagado) : 0;
  const escribir = clientesParaEscribir(datos.actividad, hoy);
  const top = masVendidos(datos.renglones);
  // "La Canasta Fresca" no se corta en "La": si la primera palabra es muy corta, va el nombre entero.
  const primeraPalabra = usuario.nombre.split(" ")[0] ?? usuario.nombre;
  const primerNombre = primeraPalabra.length > 2 ? primeraPalabra : usuario.nombre;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hola, {primerNombre}</h1>
          <p className="text-sm text-stone-600">Hoy es {formatearFecha(hoy)}.</p>
        </div>
        {permisos.has("pedidos.crear") ? (
          <Link
            href="/pedidos/nuevo"
            className="rounded-lg bg-marca-700 px-4 py-3 font-medium text-white hover:bg-marca-800"
          >
            + Nuevo pedido
          </Link>
        ) : null}
      </div>

      {/* Corte */}
      {permisos.has("proveedores.ver") ? (
        <Link
          href={`/compras?fecha=${proximoReparto}`}
          className={`flex items-center justify-between gap-3 rounded-xl p-4 shadow-sm ring-1 ${
            faltanCorte > 0 && faltanCorte <= 120
              ? "bg-amber-50 ring-amber-300"
              : "bg-white ring-stone-200 hover:ring-marca-600"
          }`}
        >
          <span>
            <span className="block font-medium">
              🛒 Pedido a Juanca para el {formatearFechaConDia(proximoReparto)}
            </span>
            <span className="block text-sm text-stone-600">
              Corte a las {ajustes.hora_corte}
              {faltanCorte > 0
                ? ` · faltan ${Math.floor(faltanCorte / 60)} h ${faltanCorte % 60} min`
                : " · ya pasó el corte"}
            </span>
          </span>
          <span className="text-sm font-medium text-marca-700">Ver lista →</span>
        </Link>
      ) : null}

      {fijosSinCrear.length > 0 ? (
        <Link
          href={`/pedidos/fijos?fecha=${proximoReparto}`}
          className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 shadow-sm ring-1 ring-amber-300"
        >
          <span>
            <span className="block font-medium">
              🏢 {fijosSinCrear.length} empresa{fijosSinCrear.length === 1 ? "" : "s"} sin pedido
              para el {formatearFechaConDia(proximoReparto)}
            </span>
            <span className="block text-sm text-stone-600">
              {fijosSinCrear.map((e) => e.nombre).join(", ")}
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium text-marca-700">Crear →</span>
        </Link>
      ) : null}

      {/* Lo de hoy */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/pedidos"
          className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200 hover:ring-marca-600"
        >
          <p className="text-sm text-stone-500">Para entregar hoy</p>
          <p className="mt-1 text-3xl font-semibold">{paraHoy.length}</p>
          <p className="text-sm text-stone-600">
            {formatearGs(paraHoy.reduce((s, p) => s + p.total, 0))}
          </p>
        </Link>
        <Link
          href="/pedidos"
          className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200 hover:ring-marca-600"
        >
          <p className="text-sm text-stone-500">Para mañana</p>
          <p className="mt-1 text-3xl font-semibold">{paraManana.length}</p>
          <p className="text-sm text-stone-600">
            {formatearGs(paraManana.reduce((s, p) => s + p.total, 0))}
          </p>
        </Link>
      </div>

      {/* Para cerrar */}
      {datos.sinCerrar.length > 0 ? (
        <section>
          <h2 className="mb-2 font-medium">
            Para cerrar precios y enviar detalle ({datos.sinCerrar.length})
          </h2>
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-amber-300">
            {datos.sinCerrar.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/pedidos/${p.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-stone-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.cliente}</span>
                    <span className="block text-sm text-stone-500">
                      {p.numero} · entrega {formatearFecha(p.fecha_entrega)}
                    </span>
                  </span>
                  <span className="text-sm tabular-nums text-stone-600">
                    {formatearGs(p.total)} est.
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Números */}
      <section>
        <h2 className="mb-2 font-medium">Nuestros números</h2>
        <div className="grid grid-cols-3 gap-3">
          {[
            { titulo: "Hoy", r: ventasHoy },
            { titulo: "Esta semana", r: ventasSemana },
            { titulo: "Este mes", r: ventasMes },
          ].map(({ titulo, r }) => (
            <div key={titulo} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-stone-200">
              <p className="text-xs text-stone-500">{titulo}</p>
              <p className="mt-1 font-semibold tabular-nums sm:text-lg">{formatearGs(r.total)}</p>
              <p className="text-xs text-stone-500">
                {r.cantidad} {r.cantidad === 1 ? "pedido" : "pedidos"}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-stone-500">
          Cuenta los pedidos con precios cerrados. Ticket promedio del mes:{" "}
          {formatearGs(ventasMes.promedio)}. Ganancia del mes en productos:{" "}
          <strong className="text-marca-800">{formatearGs(gananciaMes.ganancia)}</strong>
          {gananciaMes.sinCosto > 0
            ? ` (faltan costos en ${gananciaMes.sinCosto} pedido${gananciaMes.sinCosto > 1 ? "s" : ""})`
            : ""}
          .
        </p>
      </section>

      {verGastos ? (
        <section>
          <h2 className="mb-2 font-medium">Resultado del mes</h2>
          <div className="grid grid-cols-3 gap-3">
            <Link
              href="/gastos"
              className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-stone-200 hover:bg-stone-50"
            >
              <p className="text-xs text-stone-500">Gastos</p>
              <p className="mt-1 font-semibold tabular-nums sm:text-lg">
                {formatearGs(gastosMes.operativos)}
              </p>
              <p className="text-xs text-stone-500">combustible, bolsas…</p>
            </Link>
            <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-stone-200">
              <p className="text-xs text-stone-500">Ganancia − gastos</p>
              <p
                className={`mt-1 font-semibold tabular-nums sm:text-lg ${resultadoMes < 0 ? "text-red-700" : "text-marca-800"}`}
              >
                {formatearGs(resultadoMes)}
              </p>
              <p className="text-xs text-stone-500">sin retiros de socio</p>
            </div>
            <Link
              href="/gastos"
              className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-stone-200 hover:bg-stone-50"
            >
              <p className="text-xs text-stone-500">
                {deudaJuanca >= 0 ? "Falta pagar a Juanca" : "Adelantado a Juanca"}
              </p>
              <p className="mt-1 font-semibold tabular-nums sm:text-lg">
                {formatearGs(Math.abs(deudaJuanca))}
              </p>
              <p className="text-xs text-stone-500">según costos cargados</p>
            </Link>
          </div>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* A quién escribirle */}
        <section>
          <h2 className="mb-2 font-medium">A quién escribirle</h2>
          {escribir.length === 0 ? (
            <p className="rounded-xl bg-white px-4 py-5 text-sm text-stone-500 ring-1 ring-stone-200">
              Nadie lleva más de {DIAS_SIN_PEDIDO} días sin pedir. 👍
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
              {escribir.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                  <Link href={`/clientes/${c.id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.nombre}</span>
                    <span className="block text-sm text-stone-500">
                      Hace {c.dias} días que no pide{c.zona ? ` · ${c.zona}` : ""}
                    </span>
                  </Link>
                  {c.telefono ? (
                    <BotonWhatsApp telefono={c.telefono} nombre={c.nombre} compacto />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Más vendidos */}
        <section>
          <h2 className="mb-2 font-medium">Lo más vendido del mes</h2>
          {top.length === 0 ? (
            <p className="rounded-xl bg-white px-4 py-5 text-sm text-stone-500 ring-1 ring-stone-200">
              Todavía no hay pedidos cerrados este mes.
            </p>
          ) : (
            <ol className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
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
      </div>

      {/* A quién cobrarle */}
      {saldos ? (
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="font-medium">A quién cobrarle</h2>
            <Link href="/cobros" className="text-sm text-marca-700 hover:underline">
              Ver cobros
            </Link>
          </div>
          {aCobrar.length === 0 ? (
            <p className="rounded-xl bg-white px-4 py-5 text-sm text-stone-500 ring-1 ring-stone-200">
              Nadie debe nada por ahora. 🎉
            </p>
          ) : (
            <>
              <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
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
              <p className="mt-2 text-xs text-stone-500">
                Total para cobrar:{" "}
                <strong>{formatearGs(sumarGs(aCobrar.map((c) => c.saldo)))}</strong>
                {aCobrar.length > 6 ? ` · y ${aCobrar.length - 6} más en Cobros` : ""}
              </p>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
