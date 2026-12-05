import { z } from "zod";

export const esquemaAjustes = z.object({
  margen_porcentaje: z
    .string()
    .trim()
    .transform((v) => Number(v.replace(",", ".")))
    .pipe(
      z
        .number({ message: "Escribí el margen en números (ej.: 25)." })
        .min(0, { message: "El margen no puede ser negativo." })
        .max(500, { message: "El margen parece demasiado alto (máximo 500 %)." })
        .refine((n) => Math.round(n * 100) === n * 100, {
          message: "El margen admite hasta 2 decimales.",
        }),
    ),
  redondeo: z.coerce
    .number()
    .refine((n) => [1, 50, 100, 500, 1000].includes(n), { message: "Elegí un redondeo." }),
  hora_corte: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Elegí la hora de corte." }),
  dias_reparto: z
    .array(z.number().int().min(1).max(7))
    .min(1, { message: "Marcá al menos un día de reparto." })
    .transform((d) => [...new Set(d)].sort()),
  datos_transferencia: z
    .string()
    .trim()
    .max(1000, { message: "Máximo 1000 letras." })
    .transform((v) => (v === "" ? null : v)),
});
