import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs, sumarGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { listarCobros, listarSaldos, pendientesPorCliente } from "@/modules/cobros/queries";
import {
  MEDIOS,
  mensajeRecordatorio,
  situacionCobro,
  textoSituacion,
} from "@/modules/cobros/rules";
import { EnlaceWhatsApp } from "@/components/EnlaceWhatsApp";

export const metadata: Metadata = { title: "Cobros" };

export default async function PaginaCobros() {
  const permisos = await permisosActuales();
  if (!permisos.has("cobros.ver")) {
    return <p className="text-sm text-stone-600">No tenés permiso para ver los cobros.</p>;
  }
  const [saldos, pendientes, cobros, ajustes] = await Promise.all([
    listarSaldos(),
    pendientesPorCliente(),
    listarCobros({ limite: 20 }),
    obtenerAjustes(),
  ]);

  const conSituacion = saldos.map((s) => ({
    ...s,
    situacion: situacionCobro(s.saldo, s.pedidos_pendientes, s.entregas_por_ciclo),
  }));
  const paraCobrar = conSituacion.filter((s) => s.situacion.tipo === "cobrar");
  const enCiclo = conSituacion.filter((s) => s.situacion.tipo === "en_ciclo");
  const aFavor = conSituacion.filter((s) => s.situacion.tipo === "a_favor");
  const totalParaCobrar = sumarGs(paraCobrar.map((s) => s.saldo));
  const totalEnCiclo = sumarGs(enCiclo.map((s) => s.saldo));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Cobros</h1>
        {permisos.has("cobros.registrar") ? (
          <Link
            href="/cobros/nuevo"
            className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800"
          >
            + Registrar cobro
          </Link>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <p className="text-sm text-stone-500">Para cobrar ahora</p>
          <p className="text-2xl font-semibold tabular-nums">{formatearGs(totalParaCobrar)}</p>
          <p className="text-xs text-stone-500">
            {paraCobrar.length} cliente{paraCobrar.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <p className="text-sm text-stone-500">Empresas en ciclo</p>
          <p className="text-2xl font-semibold tabular-nums">{formatearGs(totalEnCiclo)}</p>
          <p className="text-xs text-stone-500">Se cobran al completar sus entregas</p>
        </div>
      </div>

      <section>
        <h2 className="mb-2 font-medium">A quién cobrarle</h2>
        {paraCobrar.length === 0 ? (
          <p className="rounded-xl bg-white p-4 text-sm text-stone-500 ring-1 ring-stone-200">
            Nadie debe nada por ahora. 🎉
          </p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {paraCobrar.map((s) => (
              <li key={s.cliente_id} className="space-y-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/clientes/${s.cliente_id}`}
                      className="font-medium hover:underline"
                    >
                      {s.nombre}
                    </Link>
                    <p className="text-xs text-stone-500">
                      {s.pedidos_pendientes} pedido{s.pedidos_pendientes === 1 ? "" : "s"}
                      {s.pendiente_desde ? ` · desde el ${formatearFecha(s.pendiente_desde)}` : ""}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatearGs(s.saldo)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.telefono ? (
                    <EnlaceWhatsApp
                      telefono={s.telefono}
                      mensaje={mensajeRecordatorio(
                        s.nombre,
                        s.saldo,
                        pendientes.get(s.cliente_id) ?? [],
                        ajustes.datos_transferencia,
                      )}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50"
                    >
                      Recordar por WhatsApp
                    </EnlaceWhatsApp>
                  ) : null}
                  {permisos.has("cobros.registrar") ? (
                    <Link
                      href={`/cobros/nuevo?cliente=${s.cliente_id}`}
                      className="rounded-lg bg-marca-700 px-3 py-2 text-sm font-medium text-white hover:bg-marca-800"
                    >
                      Registrar cobro
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {enCiclo.length > 0 ? (
        <section>
          <h2 className="mb-2 font-medium">Empresas en ciclo</h2>
          <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {enCiclo.map((s) => (
              <li key={s.cliente_id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <Link href={`/clientes/${s.cliente_id}`} className="font-medium hover:underline">
                  {s.nombre}
                </Link>
                <span className="text-stone-600 tabular-nums">{textoSituacion(s.situacion)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {aFavor.length > 0 ? (
        <section>
          <h2 className="mb-2 font-medium">Con saldo a favor</h2>
          <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {aFavor.map((s) => (
              <li key={s.cliente_id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <Link href={`/clientes/${s.cliente_id}`} className="font-medium hover:underline">
                  {s.nombre}
                </Link>
                <span className="text-marca-800 tabular-nums">{textoSituacion(s.situacion)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className="mb-2 font-medium text-stone-500">Últimos cobros</h2>
        {cobros.length === 0 ? (
          <p className="rounded-xl bg-white p-4 text-sm text-stone-500 ring-1 ring-stone-200">
            Todavía no hay cobros cargados.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {cobros.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/cobros/${c.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-stone-50"
                >
                  <span>
                    <span className={c.estado === "anulado" ? "line-through" : "font-medium"}>
                      {c.cliente.nombre}
                    </span>
                    <span className="block text-xs text-stone-500">
                      {c.numero} · {formatearFecha(c.fecha)} · {MEDIOS[c.medio]}
                      {c.comprobante ? " · 📎" : ""}
                      {c.estado === "anulado" ? " · Anulado" : ""}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatearGs(c.monto)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
