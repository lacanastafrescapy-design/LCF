import Link from "next/link";
import { MODULOS_PRINCIPALES } from "@/lib/modulos";
import { FECHA_INICIO_OPERACIONES, formatearFecha } from "@/lib/fechas";

export default function Inicio() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Inicio</h1>
        <p className="mt-1 text-sm text-stone-600">
          Operaciones desde el {formatearFecha(FECHA_INICIO_OPERACIONES)}.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {MODULOS_PRINCIPALES.map((m) => (
          <li key={m.ruta}>
            <Link
              href={`/${m.ruta}`}
              className="block h-full rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200 transition hover:ring-marca-600"
            >
              <span className="font-medium">{m.nombre}</span>
              <span className="mt-1 block text-sm text-stone-600">{m.descripcion}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-stone-500">El resto de los módulos está en “Más”, en el menú.</p>
    </div>
  );
}
