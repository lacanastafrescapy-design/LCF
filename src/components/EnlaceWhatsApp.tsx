"use client";

import type { ReactNode } from "react";
import { enlaceWhatsApp, enlaceWhatsAppBusinessAndroid } from "@/modules/clientes/rules";

/**
 * Enlace a WhatsApp. En Android abre directamente WhatsApp Business (el número del negocio);
 * en computadora o iPhone usa wa.me, que abre la aplicación de WhatsApp que esté instalada.
 */
export function EnlaceWhatsApp({
  telefono,
  mensaje,
  className,
  children,
  etiqueta,
}: {
  telefono: string;
  mensaje?: string;
  className?: string;
  children: ReactNode;
  etiqueta?: string;
}) {
  return (
    <a
      href={enlaceWhatsApp(telefono, mensaje)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={etiqueta}
      className={className}
      onClick={(e) => {
        if (/Android/i.test(navigator.userAgent)) {
          e.preventDefault();
          window.location.href = enlaceWhatsAppBusinessAndroid(telefono, mensaje);
        }
      }}
    >
      {children}
    </a>
  );
}
