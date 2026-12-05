import type { Metadata } from "next";
import Link from "next/link";
import { permisosActuales } from "@/lib/sesion";
import { listarClientes } from "@/modules/clientes/queries";
import { GRUPOS_CLIENTE, mostrarDias, mostrarTelefono } from "@/modules/clientes/rules";
import type { Cliente } from "@/modules/clientes/queries";
import { BotonWhatsApp } from "@/modules/clientes/components/BotonWhatsApp";

export const metadata: Metadata = { title: "Clientes" };

type Props = { searchParams: Promise<{ q?: string; inactivos?: string; grupo?: string }> };

export default async function PaginaClientes({ searchParams }: Props) {
  const { q = "", inactivos, grupo } = await searchParams;
  const verInactivos = inactivos === "1";
  const [todos, permisos] = await Promise.all([
    listarClientes({ buscar: q, inactivos: verInactivos }),
    permisosActuales(),
  ]);
  const grupoActivo = GRUPOS_CLIENTE.find(([t]) => t === grupo)?.[0];
  const clientes = grupoActivo ? todos.filter((c) => c.tipo === grupoActivo) : todos;
  const grupos = GRUPOS_CLIENTE.map(([tipo, titulo]) => ({
    tipo,
    titulo,
    lista: clientes.filter((c) => c.tipo === tipo),
  })).filter((g) => g.lista.length > 0);
  const enlace = (g?: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (verInactivos) p.set("inactivos", "1");
    if (g) p.set("grupo", g);
    const t = p.toString();
    return t ? `/clientes?${t}` : "/clientes";
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {verInactivos ? "Clientes inactivos" : "Clientes"}
        </h1>
        {permisos.has("clientes.crear") ? (
          <Link
            href="/clientes/nuevo"
            className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800"
          >
            + Nuevo
          </Link>
        ) : null}
      </div>

      <form role="search" className="flex gap-2">
        {verInactivos ? <input type="hidden" name="inactivos" value="1" /> : null}
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre, celular, zona o RUC"
          aria-label="Buscar clientes"
          className="block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-lg bg-stone-800 px-4 text-sm font-medium text-white hover:bg-stone-700"
        >
          Buscar
        </button>
      </form>

      <nav aria-label="Grupos de clientes" className="flex flex-wrap gap-2 text-sm">
        {[
          [undefined, `Todos (${todos.length})`] as const,
          ...GRUPOS_CLIENTE.filter(([t]) => todos.some((c) => c.tipo === t)).map(
            ([t, titulo]) =>
              [t, `${titulo} (${todos.filter((c) => c.tipo === t).length})`] as const,
          ),
        ].map(([t, texto]) => (
          <Link
            key={t ?? "todos"}
            href={enlace(t)}
            aria-current={grupoActivo === t ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 ring-1 ${
              grupoActivo === t
                ? "bg-marca-700 text-white ring-marca-700"
                : "bg-white text-stone-700 ring-stone-300 hover:ring-marca-600"
            }`}
          >
            {texto}
          </Link>
        ))}
      </nav>

      {clientes.length === 0 ? (
        <div className="rounded-xl bg-white p-8 text-center shadow-sm ring-1 ring-stone-200">
          <p className="font-medium">
            {q ? "No encontramos clientes con esa búsqueda." : "Todavía no hay clientes."}
          </p>
          {!q && !verInactivos && permisos.has("clientes.crear") ? (
            <p className="mt-1 text-sm text-stone-600">
              Empezá con{" "}
              <Link href="/clientes/nuevo" className="text-marca-700 underline">
                el primero
              </Link>
              .
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          {grupos.map((g) => (
            <section key={g.tipo}>
              <h2 className="mb-2 text-sm font-medium text-stone-600">
                {g.titulo} · {g.lista.length}
              </h2>
              <ListaClientes clientes={g.lista} />
            </section>
          ))}
        </div>
      )}

      <p className="text-center text-sm">
        <Link
          href={verInactivos ? "/clientes" : "/clientes?inactivos=1"}
          className="text-stone-500 hover:underline"
        >
          {verInactivos ? "Ver clientes activos" : "Ver clientes inactivos"}
        </Link>
      </p>
    </div>
  );
}

function ListaClientes({ clientes }: { clientes: Cliente[] }) {
  return (
    <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
      {clientes.map((c) => (
        <li key={c.id} className="flex items-center gap-3 px-4 py-3">
          <Link href={`/clientes/${c.id}`} className="min-w-0 flex-1">
            <span className="block truncate font-medium">{c.nombre}</span>
            <span className="block truncate text-sm text-stone-500">
              {[
                c.zona ?? c.direccion,
                c.telefono ? mostrarTelefono(c.telefono) : null,
                c.dias_pedido?.length ? mostrarDias(c.dias_pedido) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </Link>
          {c.telefono && c.activo ? (
            <BotonWhatsApp telefono={c.telefono} nombre={c.nombre} compacto />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
