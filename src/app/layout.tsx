import type { Metadata, Viewport } from "next";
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
      <body>{children}</body>
    </html>
  );
}
