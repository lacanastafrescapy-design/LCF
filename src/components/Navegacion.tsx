"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MODULOS_MAS, MODULOS_PRINCIPALES, moduloDeRuta, type Modulo } from "@/lib/modulos";

/**
 * Menú: lo de uso diario queda a la vista y el resto se abre con "Más".
 * Computadora: columna a la izquierda. Celular: barra fija abajo.
 */
export function Navegacion() {
  const pathname = usePathname();
  const activo = moduloDeRuta(pathname);
  const activoEnMas = MODULOS_MAS.some((m) => m.ruta === activo);

  return (
    <nav aria-label="Menú principal" className="text-sm">
      <MenuComputadora pathname={pathname} activo={activo} activoEnMas={activoEnMas} />
      {/* key: se cierra solo al cambiar de pantalla */}
      <BarraCelular key={pathname} pathname={pathname} activo={activo} activoEnMas={activoEnMas} />
    </nav>
  );
}

type Props = { pathname: string; activo: string | undefined; activoEnMas: boolean };

function MenuComputadora({ pathname, activo, activoEnMas }: Props) {
  const [abierto, setAbierto] = useState(activoEnMas);
  const verMas = abierto || activoEnMas;
  return (
    <ul className="hidden space-y-1 md:block">
      <li>
        <EnlaceLateral href="/" activo={pathname === "/"}>
          Inicio
        </EnlaceLateral>
      </li>
      {MODULOS_PRINCIPALES.map((m) => (
        <li key={m.ruta}>
          <EnlaceLateral href={`/${m.ruta}`} activo={activo === m.ruta}>
            {m.nombre}
          </EnlaceLateral>
        </li>
      ))}
      <li className="pt-2">
        <button
          type="button"
          aria-expanded={verMas}
          onClick={() => setAbierto(!verMas)}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-stone-600 hover:bg-marca-50"
        >
          <span aria-hidden className="text-base leading-none">
            {verMas ? "−" : "+"}
          </span>
          {verMas ? "Menos" : "Más"}
        </button>
        {verMas && (
          <ul className="mt-1 space-y-1 border-l border-stone-200 pl-2">
            {MODULOS_MAS.map((m) => (
              <li key={m.ruta}>
                <EnlaceLateral href={`/${m.ruta}`} activo={activo === m.ruta}>
                  {m.nombre}
                </EnlaceLateral>
              </li>
            ))}
          </ul>
        )}
      </li>
    </ul>
  );
}

function EnlaceLateral({
  href,
  activo,
  children,
}: {
  href: string;
  activo: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={`block rounded-md px-3 py-2 ${
        activo ? "bg-marca-50 font-medium text-marca-800" : "hover:bg-marca-50"
      }`}
    >
      {children}
    </Link>
  );
}

function BarraCelular({ pathname, activo, activoEnMas }: Props) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="md:hidden">
      {abierto && (
        <>
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setAbierto(false)}
            className="fixed inset-0 z-30 bg-stone-900/30"
          />
          <ul className="fixed inset-x-0 bottom-16 z-40 mx-3 grid grid-cols-2 gap-1 rounded-xl bg-white p-2 shadow-lg ring-1 ring-stone-200">
            {MODULOS_MAS.map((m) => (
              <li key={m.ruta}>
                <Link
                  href={`/${m.ruta}`}
                  aria-current={activo === m.ruta ? "page" : undefined}
                  className={`block rounded-md px-3 py-3 ${
                    activo === m.ruta ? "bg-marca-50 font-medium text-marca-800" : ""
                  }`}
                >
                  {m.nombre}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <ul className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <li>
          <BotonBarra href="/" activo={pathname === "/"} icono="inicio">
            Inicio
          </BotonBarra>
        </li>
        {MODULOS_PRINCIPALES.map((m) => (
          <li key={m.ruta}>
            <BotonBarra href={`/${m.ruta}`} activo={activo === m.ruta} icono={m.ruta}>
              {m.corto}
            </BotonBarra>
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-expanded={abierto}
            onClick={() => setAbierto(!abierto)}
            className={`flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs ${
              abierto || activoEnMas ? "text-marca-700" : "text-stone-500"
            }`}
          >
            <Icono nombre="mas" />
            Más
          </button>
        </li>
      </ul>
    </div>
  );
}

function BotonBarra({
  href,
  activo,
  icono,
  children,
}: {
  href: string;
  activo: boolean;
  icono: Modulo["ruta"];
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={`flex h-full flex-col items-center justify-center gap-0.5 text-xs ${
        activo ? "font-medium text-marca-700" : "text-stone-500"
      }`}
    >
      <Icono nombre={icono} />
      {children}
    </Link>
  );
}

const TRAZOS: Record<string, string> = {
  inicio: "M3 11l9-7 9 7M5 10v10h14V10",
  pedidos: "M8 4h8v3H8zM6 6H5v15h14V6h-1M9 12h6M9 16h4",
  clientes:
    "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 000-6M22 21c0-3-2-5-5-5.5",
  cobros: "M3 7h18v10H3zM12 15a3 3 0 100-6 3 3 0 000 6M6 10v.01M18 14v.01",
  mas: "M12 5v14M5 12h14",
};

function Icono({ nombre }: { nombre: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={TRAZOS[nombre] ?? TRAZOS.mas} />
    </svg>
  );
}
