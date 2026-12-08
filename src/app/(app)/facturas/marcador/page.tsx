import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { codigoMarcador } from "@/modules/facturas/ekuatia/marcador";
import { EnlaceMarcador } from "@/modules/facturas/components/EnlaceMarcador";

export const metadata: Metadata = { title: "Marcador LCF Facturar" };

/** Cómo instalar el marcador que llena e-Kuatia'i y guarda el PDF en Drive. */
export default async function PaginaMarcador() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "lcf.lacanastafresca-py.workers.dev";
  const protocolo = host.startsWith("localhost") ? "http" : "https";
  const codigo = codigoMarcador(`${protocolo}://${host}`);
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/facturas" className="text-sm text-stone-500 hover:underline">
        ← Facturas
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Marcador &quot;LCF Facturar&quot;</h1>
      <p className="text-sm text-stone-600">
        Llena la factura en e-Kuatia&apos;i con los datos del pedido y, después de emitirla, guarda
        el PDF en tu Google Drive (carpeta LCF Facturas) con el nombre &quot;DD.MM NOMBRE.pdf&quot;.
        Tu clave de Marangatu no pasa por la app.
      </p>
      <section className="space-y-3 rounded-xl bg-white p-4 text-sm ring-1 ring-stone-200">
        <h2 className="font-medium">1. Instalarlo (una sola vez, en la computadora)</h2>
        <p>
          En Chrome mostrá la barra de marcadores (Ctrl + Shift + B) y arrastrá este botón hasta
          ella:
        </p>
        <EnlaceMarcador codigo={codigo} />
      </section>
      <section className="space-y-2 rounded-xl bg-white p-4 text-sm ring-1 ring-stone-200">
        <h2 className="font-medium">2. Facturar</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Entrá a{" "}
            <a
              href="https://ekuatia.set.gov.py/ekuatiai/emitir"
              target="_blank"
              rel="noopener noreferrer"
              className="text-marca-700 underline"
            >
              e-Kuatia&apos;i → Emitir
            </a>{" "}
            y tocá <strong>LCF Facturar</strong>.
          </li>
          <li>
            En la ventanita elegí el pedido (o &quot;Factura sin pedido&quot;). Se llena solo.
          </li>
          <li>Revisá, tocá Previsualizar y Emitir.</li>
          <li>
            Tocá <strong>LCF Facturar</strong> otra vez (te lleva a DTEs Emitidos; si hace falta,
            tocalo una vez más) y en la ventanita <strong>Guardar en Drive</strong>.
          </li>
        </ol>
        <p className="text-stone-500">
          Si Chrome avisa que bloqueó una ventana emergente, permitila para ekuatia.set.gov.py.
        </p>
      </section>
    </div>
  );
}
