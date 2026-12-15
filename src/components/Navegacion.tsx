"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MODULOS, MODULOS_MAS, MODULOS_PRINCIPALES, moduloDeRuta } from "@/lib/modulos";

/** En el celular, Pedidos va dentro de "Más": el día a día se maneja desde Hoy. */
const BARRA = ["clientes", "cobros"] as const;
const EN_MAS_CELULAR = MODULOS.filter((m) => !(BARRA as readonly string[]).includes(m.ruta));

/**
 * Menú como el del CRM. Computadora: columna a la izquierda con "Nuevo pedido" bien a mano.
 * Celular: barra fija abajo con Hoy, Clientes, el botón grande de pedido, Cobros y Más.
 */
export function Navegacion({ puedeCrearPedido }: { puedeCrearPedido: boolean }) {
  const pathname = usePathname();
  const activo = moduloDeRuta(pathname);

  return (
    <nav aria-label="Menú principal" className="text-sm">
      <MenuComputadora pathname={pathname} activo={activo} puedeCrear={puedeCrearPedido} />
      {/* key: se cierra solo al cambiar de pantalla */}
      <BarraCelular
        key={pathname}
        pathname={pathname}
        activo={activo}
        puedeCrear={puedeCrearPedido}
      />
    </nav>
  );
}

type Props = { pathname: string; activo: string | undefined; puedeCrear: boolean };

function MenuComputadora({ pathname, activo, puedeCrear }: Props) {
  const activoEnMas = MODULOS_MAS.some((m) => m.ruta === activo);
  const [abierto, setAbierto] = useState(activoEnMas);
  const verMas = abierto || activoEnMas;
  return (
    <div className="hidden md:sticky md:top-6 md:block">
      {puedeCrear ? (
        <Link
          href="/pedidos/nuevo"
          className="mb-4 flex items-center justify-center gap-2 rounded-xl bg-marca-700 px-3 py-3 font-semibold text-white shadow-sm hover:bg-marca-800"
        >
          <span aria-hidden className="text-lg leading-none">
            +
          </span>
          Nuevo pedido
        </Link>
      ) : null}
      <ul className="space-y-1">
        <li>
          <EnlaceLateral href="/" activo={pathname === "/"} icono="hoy">
            Hoy
          </EnlaceLateral>
        </li>
        {MODULOS_PRINCIPALES.map((m) => (
          <li key={m.ruta}>
            <EnlaceLateral
              href={`/${m.ruta}`}
              activo={activo === m.ruta && pathname !== "/pedidos/nuevo"}
              icono={m.ruta}
            >
              {m.nombre}
            </EnlaceLateral>
          </li>
        ))}
        <li className="pt-2">
          <button
            type="button"
            aria-expanded={verMas}
            onClick={() => setAbierto(!verMas)}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-stone-600 hover:bg-stone-100"
          >
            <Icono nombre={verMas ? "menos" : "mas"} />
            {verMas ? "Menos" : "Más"}
          </button>
          {verMas && (
            <ul className="mt-1 space-y-0.5 border-l-2 border-stone-200 pl-2">
              {MODULOS_MAS.map((m) => (
                <li key={m.ruta}>
                  <Link
                    href={`/${m.ruta}`}
                    aria-current={activo === m.ruta ? "page" : undefined}
                    className={`block rounded-md px-3 py-1.5 ${
                      activo === m.ruta
                        ? "bg-marca-100 font-semibold text-marca-800"
                        : "text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    {m.nombre}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </li>
      </ul>
    </div>
  );
}

function EnlaceLateral({
  href,
  activo,
  icono,
  children,
}: {
  href: string;
  activo: boolean;
  icono: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${
        activo ? "bg-marca-100 font-semibold text-marca-800" : "text-stone-700 hover:bg-stone-100"
      }`}
    >
      <Icono nombre={icono} />
      {children}
    </Link>
  );
}

function BarraCelular({ pathname, activo, puedeCrear }: Props) {
  const [abierto, setAbierto] = useState(false);
  const activoEnMas =
    EN_MAS_CELULAR.some((m) => m.ruta === activo) && pathname !== "/pedidos/nuevo";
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
          <ul className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 mx-3 grid grid-cols-2 gap-1 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-stone-200">
            {EN_MAS_CELULAR.map((m) => (
              <li key={m.ruta}>
                <Link
                  href={`/${m.ruta}`}
                  aria-current={activo === m.ruta ? "page" : undefined}
                  className={`block rounded-lg px-3 py-3 ${
                    activo === m.ruta ? "bg-marca-100 font-semibold text-marca-800" : ""
                  }`}
                >
                  {m.nombre}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <ul className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(4.5rem+env(safe-area-inset-bottom))] grid-cols-5 items-start border-t border-stone-200 bg-white/95 pt-1.5 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <li>
          <BotonBarra href="/" activo={pathname === "/"} icono="hoy">
            Hoy
          </BotonBarra>
        </li>
        <li>
          <BotonBarra href="/clientes" activo={activo === "clientes"} icono="clientes">
            Clientes
          </BotonBarra>
        </li>
        <li className="flex justify-center">
          {puedeCrear ? (
            <Link
              href="/pedidos/nuevo"
              aria-label="Nuevo pedido"
              aria-current={pathname === "/pedidos/nuevo" ? "page" : undefined}
              className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-marca-700 text-white shadow-lg ring-4 ring-stone-50 active:scale-95"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="none">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2.4} />
              </svg>
            </Link>
          ) : (
            <BotonBarra href="/pedidos" activo={activo === "pedidos"} icono="pedidos">
              Pedidos
            </BotonBarra>
          )}
        </li>
        <li>
          <BotonBarra href="/cobros" activo={activo === "cobros"} icono="cobros">
            Cobros
          </BotonBarra>
        </li>
        <li>
          <button
            type="button"
            aria-expanded={abierto}
            onClick={() => setAbierto(!abierto)}
            className={`flex w-full flex-col items-center gap-0.5 py-1 text-xs ${
              abierto || activoEnMas ? "font-semibold text-marca-700" : "text-stone-500"
            }`}
          >
            <Icono nombre="menu" />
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
  icono: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={`flex flex-col items-center gap-0.5 py-1 text-xs ${
        activo ? "font-semibold text-marca-700" : "text-stone-500"
      }`}
    >
      <Icono nombre={icono} />
      {children}
    </Link>
  );
}

const TRAZOS: Record<string, string> = {
  hoy: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M9 15l2 2 4-4",
  pedidos: "M8 4h8v3H8zM6 6H5v15h14V6h-1M9 12h6M9 16h4",
  clientes:
    "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 000-6M22 21c0-3-2-5-5-5.5",
  cobros: "M3 7h18v10H3zM12 15a3 3 0 100-6 3 3 0 000 6M6 10v.01M18 14v.01",
  mas: "M12 5v14M5 12h14",
  menos: "M5 12h14",
  menu: "M4 7h16M4 12h16M4 17h16",
};

function Icono({ nombre }: { nombre: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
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
