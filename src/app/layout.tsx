import type { Metadata, Viewport } from "next";
import { Figtree, Fraunces } from "next/font/google";
import "./globals.css";

// Tipografías del CRM: Fraunces para títulos y cifras, Figtree para el texto. Next las sirve
// desde la propia app (sin pedirlas a Google en cada visita).
const titulo = Fraunces({ subsets: ["latin"], variable: "--fuente-titulo", display: "swap" });
const texto = Figtree({ subsets: ["latin"], variable: "--fuente-texto", display: "swap" });

export const metadata: Metadata = {
  title: { default: "La Canasta Fresca", template: "%s · La Canasta Fresca" },
  applicationName: "La Canasta Fresca",
  description: "Centro de operaciones de La Canasta Fresca",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#153d1b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PY" className={`${titulo.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
