import { z } from "zod";
import { interpretarGs } from "@/lib/dinero";
import { esFechaOperacionValida } from "@/lib/fechas";
import { MEDIOS, type Medio } from "@/modules/cobros/rules";
import { CATEGORIAS, type Categoria } from "./rules";

export const esquemaEgreso = z
  .object({
    categoria: z.enum(Object.keys(CATEGORIAS) as [Categoria], { message: "Elegí qué es." }),
    proveedor_id: z.string().transform((v) => (v === "" ? null : v)),
    monto: z
      .string()
      .trim()
      .transform((v, ctx) => {
        const monto = interpretarGs(v);
        if (monto === null || monto <= 0) {
          ctx.addIssue({ code: "custom", message: "Escribí el monto en guaraníes. Ej.: 50.000" });
          return z.NEVER;
        }
        return monto;
      }),
    fecha: z.string().refine((f) => esFechaOperacionValida(f), {
      message: "La fecha no es válida o es anterior al 01/12/2026.",
    }),
    medio: z.enum(Object.keys(MEDIOS) as [Medio]),
    descripcion: z
      .string()
      .trim()
      .max(200, { message: "La descripción es demasiado larga." })
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((d) => d.categoria !== "proveedor" || d.proveedor_id, {
    message: "Elegí a qué proveedor le pagaste.",
  })
  .refine((d) => !["otros", "colaboradores"].includes(d.categoria) || d.descripcion, {
    message: "Escribí en qué fue o a quién se le pagó.",
  })
  .transform((d) => ({ ...d, proveedor_id: d.categoria === "proveedor" ? d.proveedor_id : null }));
