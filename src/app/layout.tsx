import type { Metadata, Viewport } from "next";
import { Navegacion } from "@/components/Navegacion";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LCF OS", template: "%s · LCF OS" },
  description: "Centro de operaciones de La Canasta Fresca",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1c6c3c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PY">
      <body>
        <header className="bg-marca-700 text-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <span className="text-lg font-semibold tracking-tight">LCF OS</span>
            <span className="text-xs text-marca-100">La Canasta Fresca</span>
          </div>
        </header>
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-4 md:grid-cols-[220px_1fr] md:gap-8 md:py-8">
          <aside>
            <Navegacion />
          </aside>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
