import { z } from "zod";
import { interpretarGs } from "@/lib/dinero";
import { CATEGORIAS, UNIDADES, type Categoria, type Unidad } from "./rules";

export const esquemaProducto = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, { message: "Escribí el nombre del producto." })
    .max(80, { message: "El nombre es demasiado largo." }),
  categoria: z.enum(Object.keys(CATEGORIAS) as [Categoria], { message: "Elegí la categoría." }),
  unidad: z.enum(Object.keys(UNIDADES) as [Unidad], { message: "Elegí la unidad de venta." }),
  precio: z.string().transform((v, ctx) => {
    const monto = interpretarGs(v);
    if (monto === null || monto < 0) {
      ctx.addIssue({
        code: "custom",
        message: "Escribí el precio en guaraníes, sin coma. Ej.: 15.000",
      });
      return z.NEVER;
    }
    return monto;
  }),
  notas: z
    .string()
    .trim()
    .max(500, { message: "Las notas son demasiado largas." })
    .transform((v) => (v === "" ? null : v)),
});

export type DatosProducto = z.output<typeof esquemaProducto>;

export function leerFormularioProducto(datos: FormData) {
  const texto = (campo: string) => String(datos.get(campo) ?? "");
  return {
    nombre: texto("nombre"),
    categoria: texto("categoria") || "verduras",
    unidad: texto("unidad") || "kg",
    precio: texto("precio"),
    notas: texto("notas"),
  };
}
