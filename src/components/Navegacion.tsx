import Link from "next/link";
import { MODULOS } from "@/lib/modulos";

/** Menú lateral en computadora; en el celular se muestra como lista desplegable. */
export function Navegacion() {
  return (
    <nav aria-label="Módulos" className="text-sm">
      <details className="group md:hidden">
        <summary className="cursor-pointer list-none rounded-lg bg-white px-4 py-3 font-medium shadow-sm ring-1 ring-stone-200">
          Menú
        </summary>
        <ul className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-white p-2 shadow-sm ring-1 ring-stone-200">
          <ListaModulos />
        </ul>
      </details>
      <ul className="hidden space-y-1 md:block">
        <ListaModulos />
      </ul>
    </nav>
  );
}

function ListaModulos() {
  return (
    <>
      <li>
        <Link href="/" className="block rounded-md px-3 py-2 font-medium hover:bg-marca-50">
          Inicio
        </Link>
      </li>
      {MODULOS.map((m) => (
        <li key={m.ruta}>
          <Link href={`/${m.ruta}`} className="block rounded-md px-3 py-2 hover:bg-marca-50">
            {m.nombre}
          </Link>
        </li>
      ))}
    </>
  );
}
