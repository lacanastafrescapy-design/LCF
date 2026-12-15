import Link from "next/link";
import { formatearGs, sumarGs } from "@/lib/dinero";
import { formatearFecha, formatearFechaConDia } from "@/lib/fechas";
import { ESTADOS } from "@/modules/pedidos/rules";
import { BotonWhatsApp } from "@/modules/clientes/components/BotonWhatsApp";
import type { PedidoDeHoy } from "../queries";
import {
  moverDia,
  numerosDelDia,
  relativoAHoy,
  resumenRenglones,
  tituloDelDia,
  type ClienteConDias,
} from "../rules";
import { AccionesHoy } from "./AccionesHoy";

export type AvisosDelDia = {
  corte: { fecha: string; texto: string; urgente: boolean } | null;
  fijosSinCrear: { fecha: string; nombres: string[] } | null;
  sinCerrar: {
    id: string;
    numero: string;
    cliente: string;
    fecha_entrega: string;
    total: number;
  }[];
  atrasados: {
    id: string;
    numero: string;
    cliente: string;
    fecha_entrega: string;
    total: number;
  }[];
};

export type PermisosHoy = {
  crear: boolean;
  entregar: boolean;
  confirmar: boolean;
  cobrar: boolean;
  verCobros: boolean;
};

type Props = {
  fecha: string;
  hoy: string;
  pedidos: PedidoDeHoy[];
  lesToca: ClienteConDias[];
  avisos: AvisosDelDia;
  escribir: {
    id: string;
    nombre: string;
    telefono: string | null;
    zona: string | null;
    dias: number;
  }[];
  permisos: PermisosHoy;
};

/** La pantalla Hoy, como en el CRM: el día de trabajo con todo a un toque. */
export function VistaHoy({ fecha, hoy, pedidos, lesToca, avisos, escribir, permisos }: Props) {
  const numeros = numerosDelDia(pedidos);
  const faltaCobrar = permisos.verCobros
    ? sumarGs(pedidos.map((p) => (p.estado === "anulado" ? 0 : (p.pendiente ?? 0))))
    : null;
  const relativo = relativoAHoy(fecha, hoy);
  const esHoy = fecha === hoy;

  return (
    <div className="space-y-6">
      {/* Barra del día */}
      <div className="flex items-center gap-2">
        <FlechaDia href={`/?dia=${moverDia(fecha, -1)}`} etiqueta="Día anterior" sentido="atras" />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h1 className="truncate text-2xl leading-tight sm:text-3xl">{tituloDelDia(fecha)}</h1>
          <p className="text-sm text-stone-600">
            {relativo ? <strong className="text-marca-700">{relativo}</strong> : null}
            {relativo ? " · " : ""}
            {numeros.pedidos} {numeros.pedidos === 1 ? "pedido" : "pedidos"}
            {esHoy ? null : (
              <>
                {" · "}
                <Link href="/" className="font-medium text-marca-700 underline">
                  Volver a hoy
                </Link>
              </>
            )}
          </p>
        </div>
        <FlechaDia
          href={`/?dia=${moverDia(fecha, 1)}`}
          etiqueta="Día siguiente"
          sentido="adelante"
        />
      </div>

      {/* Números del día */}
      <div
        className={`grid gap-3 ${faltaCobrar === null ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}
      >
        <Numero titulo="Ventas del día" valor={formatearGs(numeros.total)} />
        <Numero titulo="Pedidos" valor={String(numeros.pedidos)} />
        <Numero
          titulo="Entregados"
          valor={`${numeros.entregados}/${numeros.pedidos}`}
          resaltado={numeros.porEntregar > 0 && fecha <= hoy}
        />
        {faltaCobrar !== null ? (
          <Numero
            titulo="Falta cobrar"
            valor={formatearGs(faltaCobrar)}
            resaltado={faltaCobrar > 0}
          />
        ) : null}
      </div>

      {/* Avisos (solo en el día de hoy) */}
      {esHoy ? <Avisos avisos={avisos} /> : null}

      {/* Les toca y no tienen pedido */}
      {lesToca.length > 0 ? (
        <section className="rounded-2xl bg-citrico-100/60 p-4 ring-1 ring-citrico-500/30">
          <h2 className="text-lg">Les toca {esHoy ? "hoy" : "este día"} y no tienen pedido</h2>
          <p className="mb-3 text-sm text-stone-600">Según los días de entrega de cada cliente.</p>
          <ul className="flex flex-wrap gap-2">
            {lesToca.map((c) => (
              <li key={c.id}>
                {permisos.crear ? (
                  <Link
                    href={`/pedidos/nuevo?cliente=${c.id}`}
                    className="inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-3.5 text-sm font-medium ring-1 ring-stone-200 hover:ring-marca-600"
                  >
                    + {c.nombre}
                  </Link>
                ) : (
                  <span className="inline-flex min-h-10 items-center rounded-full bg-white px-3.5 text-sm ring-1 ring-stone-200">
                    {c.nombre}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Pedidos del día */}
      <section className="space-y-3">
        {pedidos.length === 0 ? (
          <div className="rounded-2xl bg-white px-5 py-8 text-center ring-1 ring-stone-200">
            <p className="text-stone-600">No hay pedidos para este día.</p>
            {permisos.crear ? (
              <Link
                href="/pedidos/nuevo"
                className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-marca-700 px-4 font-semibold text-white hover:bg-marca-800"
              >
                + Cargar un pedido
              </Link>
            ) : null}
          </div>
        ) : (
          pedidos.map((p) => <TarjetaDelDia key={p.id} pedido={p} permisos={permisos} />)
        )}
      </section>

      {/* A quién escribirle */}
      {esHoy && escribir.length > 0 ? (
        <section>
          <h2 className="mb-2 text-lg">A quién escribirle</h2>
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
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
        </section>
      ) : null}
    </div>
  );
}

function FlechaDia({
  href,
  etiqueta,
  sentido,
}: {
  href: string;
  etiqueta: string;
  sentido: "atras" | "adelante";
}) {
  return (
    <Link
      href={href}
      aria-label={etiqueta}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl text-stone-700 ring-1 ring-stone-200 hover:ring-marca-600"
    >
      <span aria-hidden>{sentido === "atras" ? "‹" : "›"}</span>
    </Link>
  );
}

function Numero({
  titulo,
  valor,
  resaltado = false,
}: {
  titulo: string;
  valor: string;
  resaltado?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl p-3.5 ring-1 ${
        resaltado ? "bg-citrico-100 ring-citrico-500/40" : "bg-white ring-stone-200"
      }`}
    >
      <p className="text-xs font-medium text-stone-600">{titulo}</p>
      <p className="cifra mt-1 truncate text-xl sm:text-2xl">{valor}</p>
    </div>
  );
}

function Avisos({ avisos }: { avisos: AvisosDelDia }) {
  const { corte, fijosSinCrear, sinCerrar, atrasados } = avisos;
  if (!corte && !fijosSinCrear && sinCerrar.length === 0 && atrasados.length === 0) return null;
  const fila =
    "flex items-center justify-between gap-3 rounded-2xl px-4 py-3 ring-1 hover:ring-marca-600";
  return (
    <section className="space-y-2">
      {corte ? (
        <Link
          href={`/compras?fecha=${corte.fecha}`}
          className={`${fila} ${corte.urgente ? "bg-citrico-100 ring-citrico-500/50" : "bg-white ring-stone-200"}`}
        >
          <span>
            <span className="block font-medium">
              🛒 Pedido a Juanca para el {formatearFechaConDia(corte.fecha)}
            </span>
            <span className="block text-sm text-stone-600">{corte.texto}</span>
          </span>
          <span className="shrink-0 text-sm font-semibold text-marca-700">Ver lista →</span>
        </Link>
      ) : null}
      {fijosSinCrear ? (
        <Link
          href={`/pedidos/fijos?fecha=${fijosSinCrear.fecha}`}
          className={`${fila} bg-citrico-100 ring-citrico-500/50`}
        >
          <span className="min-w-0">
            <span className="block font-medium">
              🏢 {fijosSinCrear.nombres.length} empresa
              {fijosSinCrear.nombres.length === 1 ? "" : "s"} sin pedido para el{" "}
              {formatearFechaConDia(fijosSinCrear.fecha)}
            </span>
            <span className="block truncate text-sm text-stone-600">
              {fijosSinCrear.nombres.join(", ")}
            </span>
          </span>
          <span className="shrink-0 text-sm font-semibold text-marca-700">Crear →</span>
        </Link>
      ) : null}
      {atrasados.length > 0 ? (
        <ListaAviso
          titulo={`Días pasados sin marcar entregados (${atrasados.length})`}
          items={atrasados}
          sufijo=""
        />
      ) : null}
      {sinCerrar.length > 0 ? (
        <ListaAviso
          titulo={`Para cerrar precios y enviar detalle (${sinCerrar.length})`}
          items={sinCerrar}
          sufijo=" est."
        />
      ) : null}
    </section>
  );
}

function ListaAviso({
  titulo,
  items,
  sufijo,
}: {
  titulo: string;
  items: AvisosDelDia["sinCerrar"];
  sufijo: string;
}) {
  return (
    <details className="group rounded-2xl bg-white ring-1 ring-citrico-500/50">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium">
        <span>⚠️ {titulo}</span>
        <span aria-hidden className="text-stone-500 transition group-open:rotate-90">
          ›
        </span>
      </summary>
      <ul className="divide-y divide-stone-100 border-t border-stone-100">
        {items.map((p) => (
          <li key={p.id}>
            <Link
              href={`/pedidos/${p.id}`}
              className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-stone-50"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.cliente}</span>
                <span className="block text-sm text-stone-500">
                  {p.numero} · entrega {formatearFecha(p.fecha_entrega)}
                </span>
              </span>
              <span className="text-sm text-stone-600 tabular-nums">
                {formatearGs(p.total)}
                {sufijo}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

function TarjetaDelDia({ pedido: p, permisos }: { pedido: PedidoDeHoy; permisos: PermisosHoy }) {
  const entregado = p.estado === "entregado";
  const anulado = p.estado === "anulado";
  return (
    <article
      className={`space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ${
        entregado ? "ring-marca-100" : "ring-stone-200"
      } ${anulado ? "opacity-60" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-titulo truncate text-lg leading-tight font-bold">
            <Link href={`/clientes/${p.cliente.id}`} className="hover:underline">
              {p.cliente.nombre}
            </Link>
          </h3>
          <p className="truncate text-sm text-stone-500">
            {p.numero}
            {p.cliente.zona ? ` · ${p.cliente.zona}` : ""}
          </p>
        </div>
        <p className="cifra shrink-0 text-lg">{formatearGs(p.total)}</p>
      </div>

      {p.renglones.length > 0 ? (
        <p className="text-sm text-stone-700">{resumenRenglones(p.renglones)}</p>
      ) : null}

      <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
        <span className={`rounded-full px-2.5 py-1 ${ESTADOS[p.estado].clase}`}>
          {entregado ? "✓ " : ""}
          {ESTADOS[p.estado].nombre}
        </span>
        {p.pendiente === null || anulado ? null : p.pendiente > 0 ? (
          <span className="rounded-full bg-citrico-100 px-2.5 py-1 text-citrico-700">
            Falta cobrar {formatearGs(p.pendiente)}
          </span>
        ) : (
          <span className="rounded-full bg-marca-100 px-2.5 py-1 text-marca-800">✓ Cobrado</span>
        )}
        {p.cerrado_en ? (
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-600">
            🔒 Precios cerrados
          </span>
        ) : anulado ? null : (
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-600">
            Precios estimados
          </span>
        )}
      </div>

      {p.notas ? <p className="text-sm text-stone-600 italic">“{p.notas}”</p> : null}

      {anulado ? null : (
        <AccionesHoy
          id={p.id}
          clienteId={p.cliente.id}
          estado={p.estado}
          pendiente={p.pendiente}
          puedeEntregar={permisos.entregar}
          puedeConfirmar={permisos.confirmar}
          puedeCobrar={permisos.cobrar}
        />
      )}
    </article>
  );
}
