import { z } from "zod";
import { esFechaOperacionValida } from "@/lib/fechas";
import { interpretarCantidad } from "./rules";

const renglon = z.object({
  id: z.uuid().optional(),
  producto_id: z.uuid({ message: "Elegí un producto." }),
  cantidad: z.union([z.number(), z.string()]).transform((v, ctx) => {
    const n = typeof v === "number" ? v : interpretarCantidad(v);
    if (n === null || !(n > 0) || Math.round(n * 1000) !== n * 1000) {
      ctx.addIssue({ code: "custom", message: "Revisá las cantidades (ej.: 2,5)." });
      return z.NEVER;
    }
    return n;
  }),
  precio_unitario: z
    .number({ message: "Revisá los precios." })
    .int({ message: "Los precios van sin decimales." })
    .min(0, { message: "Los precios no pueden ser negativos." }),
  /** Costo unitario del proveedor. Si no viene, el renglón conserva el que tenía. */
  costo_unitario: z
    .number({ message: "Revisá los costos." })
    .int({ message: "Los costos van sin decimales." })
    .min(0, { message: "Los costos no pueden ser negativos." })
    .nullable()
    .optional(),
});

/** Lo que manda el formulario de pedido (como JSON). */
export const esquemaPedido = z.object({
  cliente_id: z.uuid({ message: "Elegí el cliente." }),
  fecha_entrega: z
    .string()
    .refine(esFechaOperacionValida, { message: "Elegí una fecha de entrega válida." }),
  envio: z.number().int().min(0, { message: "El envío no puede ser negativo." }),
  notas: z
    .string()
    .trim()
    .max(1000)
    .transform((v) => (v === "" ? null : v)),
  renglones: z.array(renglon).min(1, { message: "Agregá al menos un producto." }).max(80),
});

export type DatosPedido = z.output<typeof esquemaPedido>;
