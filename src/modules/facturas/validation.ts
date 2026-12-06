import { z } from "zod";
import { interpretarGs } from "@/lib/dinero";
import { esFechaOperacionValida } from "@/lib/fechas";
import { normalizarNumeroFactura } from "./rules";

export const esquemaFactura = z.object({
  numero: z.string().transform((v, ctx) => {
    const n = normalizarNumeroFactura(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "El número de factura es así: 001-001-0000123." });
      return z.NEVER;
    }
    return n;
  }),
  cliente_id: z.uuid({ message: "Elegí el cliente." }),
  pedido_id: z.string().transform((v) => (v === "" ? null : v)),
  fecha: z.string().refine((f) => esFechaOperacionValida(f), {
    message: "La fecha no es válida o es anterior al 01/12/2026.",
  }),
  monto: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const monto = interpretarGs(v);
      if (monto === null || monto <= 0) {
        ctx.addIssue({ code: "custom", message: "Escribí el total de la factura. Ej.: 74.000" });
        return z.NEVER;
      }
      return monto;
    }),
  con_nombre: z.boolean(),
  notas: z
    .string()
    .trim()
    .max(500)
    .transform((v) => (v === "" ? null : v)),
});
