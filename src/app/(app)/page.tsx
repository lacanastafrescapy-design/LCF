import Link from "next/link";
import { MODULOS } from "@/lib/modulos";
import { FECHA_INICIO_OPERACIONES, formatearFecha } from "@/lib/fechas";

export default function Inicio() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Centro de operaciones</h1>
        <p className="mt-1 text-sm text-stone-600">
          Operaciones desde el {formatearFecha(FECHA_INICIO_OPERACIONES)}. Los módulos se habilitan
          por etapas.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULOS.map((m) => (
          <li key={m.ruta}>
            <Link
              href={`/${m.ruta}`}
              className="block h-full rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200 transition hover:ring-marca-600"
            >
              <span className="font-medium">{m.nombre}</span>
              <span className="mt-1 block text-sm text-stone-600">{m.descripcion}</span>
              <span className="mt-3 inline-block rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                Etapa {m.etapa}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
