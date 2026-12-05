import type { Metadata } from "next";
import { ProcesarEnlace } from "./Procesar";

export const metadata: Metadata = { title: "Abriendo tu cuenta" };

export default function PaginaEnlace() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-marca-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-stone-200">
        <ProcesarEnlace />
      </div>
    </main>
  );
}
