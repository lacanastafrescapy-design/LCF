import type { Metadata, Viewport } from "next";
// Tipografías del CRM: Fraunces para títulos y cifras, Figtree para el texto. Vienen en el
// paquete (sin pedirlas a Google al publicar ni en cada visita).
import "@fontsource-variable/fraunces";
import "@fontsource-variable/figtree";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "La Canasta Fresca", template: "%s · La Canasta Fresca" },
  applicationName: "La Canasta Fresca",
  description: "Centro de operaciones de La Canasta Fresca",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#153d1b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PY">
      <body>{children}</body>
    </html>
  );
}
