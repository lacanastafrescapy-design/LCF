import { z } from "zod";
import { interpretarGs } from "@/lib/dinero";
import { esFechaOperacionValida } from "@/lib/fechas";
import { MEDIOS, type Medio } from "./rules";

export const esquemaCobro = z.object({
  cliente_id: z.uuid({ message: "Elegí el cliente." }),
  monto: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const monto = interpretarGs(v);
      if (monto === null || monto <= 0) {
        ctx.addIssue({ code: "custom", message: "Escribí el monto en guaraníes. Ej.: 74.000" });
        return z.NEVER;
      }
      return monto;
    }),
  fecha: z.string().refine((f) => esFechaOperacionValida(f), {
    message: "La fecha no es válida o es anterior al 01/12/2026.",
  }),
  medio: z.enum(Object.keys(MEDIOS) as [Medio], { message: "Elegí cómo pagó." }),
  referencia: z
    .string()
    .trim()
    .max(80, { message: "El número de operación es demasiado largo." })
    .transform((v) => (v === "" ? null : v)),
  notas: z
    .string()
    .trim()
    .max(500, { message: "Las notas son demasiado largas." })
    .transform((v) => (v === "" ? null : v)),
});

export type DatosCobro = z.output<typeof esquemaCobro>;

export const esquemaAnulacion = z.object({
  motivo: z.string().trim().min(3, { message: "Escribí el motivo (mínimo 3 letras)." }).max(500),
});
