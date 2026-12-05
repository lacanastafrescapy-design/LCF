import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearGs } from "@/lib/dinero";
import { permisosActuales } from "@/lib/sesion";
import { historialPrecios, obtenerProducto } from "@/modules/productos/queries";
import { CATEGORIAS, UNIDADES, variacionPorcentual } from "@/modules/productos/rules";
import { desactivarProducto, editarProducto, reactivarProducto } from "@/modules/productos/actions";
import { FormularioProducto } from "@/modules/productos/components/FormularioProducto";
import { FormularioBaja } from "@/components/FormularioBaja";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ guardado?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const producto = await obtenerProducto((await params).id);
  return { title: producto?.nombre ?? "Producto" };
}

const fechaHora = new Intl.DateTimeFormat("es-PY", {
  timeZone: "America/Asuncion",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function PaginaProducto({ params, searchParams }: Props) {
  const { id } = await params;
  const { guardado } = await searchParams;
  const [producto, permisos, historial] = await Promise.all([
    obtenerProducto(id),
    permisosActuales(),
    historialPrecios(id),
  ]);
  if (!producto) notFound();
  const puedeEditar = permisos.has("productos.editar") || permisos.has("productos.precios");

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href="/productos" className="text-sm text-stone-500 hover:underline">
        ← Productos
      </Link>
      {guardado ? (
        <p role="status" className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-800">
          Cambios guardados.
        </p>
      ) : null}

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{producto.nombre}</h1>
        <p className="text-sm text-stone-500">
          {producto.numero} · {CATEGORIAS[producto.categoria]} ·{" "}
          <strong className="text-stone-800">
            {formatearGs(producto.precio)} / {UNIDADES[producto.unidad].corto}
          </strong>
          {producto.activo ? null : (
            <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-xs">Inactivo</span>
          )}
        </p>
      </div>

      {puedeEditar && producto.activo ? (
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
          <FormularioProducto
            accion={editarProducto.bind(null, id)}
            producto={producto}
            volver="/productos"
          />
        </div>
      ) : null}

      <section>
        <h2 className="mb-2 font-medium">Historial de precios</h2>
        <ul className="divide-y divide-stone-100 rounded-xl bg-white text-sm shadow-sm ring-1 ring-stone-200">
          {historial.map((c) => {
            const variacion =
              c.precio_anterior === null
                ? null
                : variacionPorcentual(c.precio_anterior, c.precio_nuevo);
            return (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span>
                  <span className="tabular-nums">{formatearGs(c.precio_nuevo)}</span>
                  {variacion !== null && variacion !== 0 ? (
                    <span
                      className={variacion > 0 ? "ml-2 text-naranja-600" : "ml-2 text-marca-700"}
                    >
                      {variacion > 0 ? "▲" : "▼"} {Math.abs(variacion)}%
                    </span>
                  ) : c.precio_anterior === null ? (
                    <span className="ml-2 text-stone-400">precio inicial</span>
                  ) : null}
                </span>
                <span className="text-right text-stone-500">
                  {fechaHora.format(new Date(c.cambiado_en))}
                  {c.usuario ? ` · ${c.usuario.nombre}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {producto.activo ? (
        permisos.has("productos.desactivar") ? (
          <FormularioBaja
            accion={desactivarProducto.bind(null, id)}
            que="producto"
            ejemplo="Ej.: ya no lo vendemos"
          />
        ) : null
      ) : (
        <div className="rounded-xl bg-stone-100 p-4 text-sm">
          <p>
            <strong>Inactivo.</strong> Motivo: {producto.motivo_baja}
          </p>
          {permisos.has("productos.desactivar") ? (
            <form action={reactivarProducto.bind(null, id)} className="mt-2">
              <button type="submit" className="font-medium text-marca-700 hover:underline">
                Reactivar producto
              </button>
            </form>
          ) : null}
        </div>
      )}
    </div>
  );
}
