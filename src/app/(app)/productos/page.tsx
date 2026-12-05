import type { Metadata } from "next";
import Link from "next/link";
import { formatearGs } from "@/lib/dinero";
import { permisosActuales } from "@/lib/sesion";
import { listarProductos } from "@/modules/productos/queries";
import { CATEGORIAS, UNIDADES, agruparPorCategoria } from "@/modules/productos/rules";

export const metadata: Metadata = { title: "Productos y precios" };

type Props = { searchParams: Promise<{ q?: string; inactivos?: string; guardado?: string }> };

export default async function PaginaProductos({ searchParams }: Props) {
  const { q = "", inactivos, guardado } = await searchParams;
  const verInactivos = inactivos === "1";
  const [productos, permisos] = await Promise.all([
    listarProductos({ buscar: q, inactivos: verInactivos }),
    permisosActuales(),
  ]);
  const grupos = agruparPorCategoria(productos);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {verInactivos ? "Productos inactivos" : "Productos y precios"}
        </h1>
        {permisos.has("productos.crear") ? (
          <Link
            href="/productos/nuevo"
            className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800"
          >
            + Nuevo
          </Link>
        ) : null}
      </div>

      {guardado ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          {guardado} guardado.{" "}
          <Link href="/productos/nuevo" className="font-medium underline">
            Cargar otro
          </Link>
        </p>
      ) : null}

      <form role="search" className="flex gap-2">
        {verInactivos ? <input type="hidden" name="inactivos" value="1" /> : null}
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar producto"
          aria-label="Buscar productos"
          className="block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-lg bg-stone-800 px-4 text-sm font-medium text-white"
        >
          Buscar
        </button>
      </form>

      {grupos.length === 0 ? (
        <div className="rounded-xl bg-white p-8 text-center shadow-sm ring-1 ring-stone-200">
          <p className="font-medium">
            {q ? "No encontramos productos con esa búsqueda." : "Todavía no hay productos."}
          </p>
        </div>
      ) : (
        grupos.map((g) => (
          <section key={g.categoria}>
            <h2 className="mb-2 text-sm font-medium tracking-wide text-stone-500 uppercase">
              {CATEGORIAS[g.categoria]}
            </h2>
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
              {g.items.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/productos/${p.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-stone-50"
                  >
                    <span className="font-medium">{p.nombre}</span>
                    <span className="text-right tabular-nums">
                      {formatearGs(p.precio)}
                      <span className="text-sm text-stone-500"> / {UNIDADES[p.unidad].corto}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <p className="text-center text-sm">
        <Link
          href={verInactivos ? "/productos" : "/productos?inactivos=1"}
          className="text-stone-500 hover:underline"
        >
          {verInactivos ? "Ver productos activos" : "Ver productos inactivos"}
        </Link>
      </p>
    </div>
  );
}
