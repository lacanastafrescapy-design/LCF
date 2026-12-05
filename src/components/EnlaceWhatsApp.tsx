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
  alAbrir,
}: {
  telefono: string;
  mensaje?: string;
  className?: string;
  children: ReactNode;
  etiqueta?: string;
  /** Se llama al tocar el enlace (por ejemplo, para marcar el mensaje como enviado). */
  alAbrir?: () => void;
}) {
  return (
    <a
      href={enlaceWhatsApp(telefono, mensaje)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={etiqueta}
      className={className}
      onClick={(e) => {
        alAbrir?.();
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
