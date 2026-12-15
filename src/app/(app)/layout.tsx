import Image from "next/image";
import Link from "next/link";
import { Navegacion } from "@/components/Navegacion";
import { exigirUsuario, permisosActuales } from "@/lib/sesion";
import { cerrarSesion } from "@/app/login/acciones";

const NOMBRE_ROL: Record<string, string> = {
  duenio: "Dueño",
  administracion: "Administración",
  socio: "Socio",
  ventas: "Ventas",
  reparto: "Reparto",
};

/** Todo lo que está dentro de (app) exige un usuario activo de LCF OS. */
export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const [usuario, permisos] = await Promise.all([exigirUsuario(), permisosActuales()]);
  return (
    <>
      <header className="bg-marca-800 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white">
              <Image src="/marca/canasta.png" alt="" width={32} height={27} priority />
            </span>
            <span className="font-titulo text-lg leading-tight font-bold">La Canasta Fresca</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/cuenta"
              aria-label="Mi cuenta"
              className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-marca-700"
            >
              <span aria-hidden className="text-lg sm:hidden">
                👤
              </span>
              <span className="hidden text-right leading-tight sm:block">
                {usuario.nombre}
                <span className="block text-xs text-marca-100">
                  {NOMBRE_ROL[usuario.rol] ?? usuario.rol}
                </span>
              </span>
            </Link>
            <form action={cerrarSesion}>
              <button
                type="submit"
                className="rounded-lg bg-marca-700 px-3 py-2 text-xs font-medium hover:bg-marca-600"
              >
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-4 px-4 pt-4 pb-28 md:grid-cols-[210px_1fr] md:gap-8 md:py-8">
        <aside>
          <Navegacion puedeCrearPedido={permisos.has("pedidos.crear")} />
        </aside>
        <main>{children}</main>
      </div>
    </>
  );
}
