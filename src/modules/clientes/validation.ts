import { z } from "zod";
import { interpretarGs } from "@/lib/dinero";
import { TIPOS_CLIENTE, normalizarDocumento, normalizarTelefono } from "./rules";

const textoOpcional = (max: number, mensaje: string) =>
  z
    .string()
    .trim()
    .max(max, { message: mensaje })
    .transform((v) => (v === "" ? null : v));

/** Formulario de alta y edición de clientes. Los mensajes se muestran tal cual. */
export const esquemaCliente = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, { message: "Escribí el nombre del cliente." })
      .max(120, { message: "El nombre es demasiado largo." }),
    tipo: z.enum(Object.keys(TIPOS_CLIENTE) as [keyof typeof TIPOS_CLIENTE], {
      message: "Elegí el tipo de cliente.",
    }),
    telefono: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        const normalizado = normalizarTelefono(v);
        if (!normalizado) {
          ctx.addIssue({
            code: "custom",
            message: "El celular no parece válido. Ej.: 0981 123 456",
          });
          return z.NEVER;
        }
        return normalizado;
      }),
    documento: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        const normalizado = normalizarDocumento(v);
        if (!normalizado) {
          ctx.addIssue({
            code: "custom",
            message: "El RUC o CI solo lleva números. Ej.: 80012345-6",
          });
          return z.NEVER;
        }
        return normalizado;
      }),
    razon_social: textoOpcional(160, "La razón social es demasiado larga."),
    requiere_factura: z.boolean(),
    direccion: textoOpcional(300, "La dirección es demasiado larga."),
    zona: textoOpcional(80, "La zona es demasiado larga."),
    ubicacion_url: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        if (!/^https:\/\/\S+$/.test(v)) {
          ctx.addIssue({
            code: "custom",
            message: "Pegá el enlace completo de Google Maps (https://…).",
          });
          return z.NEVER;
        }
        return v;
      }),
    notas: textoOpcional(1000, "Las notas son demasiado largas."),
    dias_pedido: z.array(z.number().int().min(1).max(7)).transform((d) => [...new Set(d)].sort()),
    presupuesto_fijo: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        const monto = interpretarGs(v);
        if (monto === null || monto <= 0) {
          ctx.addIssue({
            code: "custom",
            message: "Escribí el presupuesto en guaraníes. Ej.: 200.000",
          });
          return z.NEVER;
        }
        return monto;
      }),
    entregas_por_ciclo: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 60) {
          ctx.addIssue({
            code: "custom",
            message: "Escribí cada cuántas entregas se cobra (1 a 60).",
          });
          return z.NEVER;
        }
        return n;
      }),
  })
  .refine((d) => !d.requiere_factura || d.documento, {
    message: "Para facturarle necesitás su RUC o CI.",
    path: ["documento"],
  });

export type DatosCliente = z.output<typeof esquemaCliente>;

export const esquemaBaja = z.object({
  motivo: z.string().trim().min(3, { message: "Escribí el motivo (mínimo 3 letras)." }).max(300),
});

/** Lee el formulario HTML a un objeto para validar. */
export function leerFormularioCliente(datos: FormData) {
  const texto = (campo: string) => String(datos.get(campo) ?? "");
  return {
    nombre: texto("nombre"),
    tipo: texto("tipo") || "particular",
    telefono: texto("telefono"),
    documento: texto("documento"),
    razon_social: texto("razon_social"),
    requiere_factura: datos.get("requiere_factura") === "on",
    direccion: texto("direccion"),
    zona: texto("zona"),
    ubicacion_url: texto("ubicacion_url"),
    notas: texto("notas"),
    dias_pedido: datos.getAll("dias_pedido").map((d) => Number(d)),
    presupuesto_fijo: texto("presupuesto_fijo"),
    entregas_por_ciclo: texto("entregas_por_ciclo"),
  };
}
