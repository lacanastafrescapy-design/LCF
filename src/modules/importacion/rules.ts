/** Importación de la planilla "Gestión 2027": lectura del archivo y textos del resumen. */
import { z } from "zod";

export const TAMANIO_MAXIMO_IMPORTACION = 5 * 1024 * 1024;

const clave = z.string().trim().min(1).max(200);
const fecha = z.iso.date();
const monto = z.number().int().nonnegative();

/** Forma del archivo que arma la planilla. La base vuelve a validar todo al guardar. */
export const esquemaImportacion = z.object({
  version: z.literal(1),
  generado: z.string().optional(),
  proveedores: z.array(z.object({ clave, nombre: z.string().trim().min(2).max(120) })).default([]),
  clientes: z
    .array(
      z.object({
        clave,
        nombre: z.string().trim().min(2).max(120),
        tipo: z.enum(["particular", "empresa", "petra", "gastronomia", "otro"]),
        telefono: z
          .string()
          .regex(/^595[0-9]{8,10}$/)
          .nullish(),
        documento: z
          .string()
          .regex(/^[0-9]{3,10}(-[0-9])?$/)
          .nullish(),
        razon_social: z.string().max(160).nullish(),
        direccion: z.string().max(300).nullish(),
        zona: z.string().max(80).nullish(),
        notas: z.string().max(1000).nullish(),
        dias_pedido: z.array(z.number().int().min(1).max(7)).default([]),
        presupuesto_fijo: monto.nullish(),
        entregas_por_ciclo: z.number().int().min(1).max(60).nullish(),
        activo: z.boolean().default(true),
      }),
    )
    .default([]),
  productos: z
    .array(
      z.object({
        clave,
        nombre: z.string().trim().min(2).max(80),
        unidad: z.enum([
          "kg",
          "unidad",
          "docena",
          "caja",
          "bolsa",
          "mazo",
          "plancha",
          "paquete",
          "cacho",
        ]),
        categoria: z.enum(["frutas", "verduras", "hortalizas", "huevos", "almacen", "otros"]),
        precio: monto,
        notas: z.string().max(500).nullish(),
      }),
    )
    .default([]),
  pedidos: z
    .array(
      z.object({
        clave,
        cliente: clave,
        fecha_entrega: fecha,
        estado: z.enum(["tomado", "confirmado", "entregado", "anulado"]),
        cerrado: z.boolean(),
        envio: monto.optional(),
        notas: z.string().max(1000).nullish(),
        renglones: z
          .array(
            z.object({
              producto: clave,
              cantidad: z.number().positive(),
              precio_unitario: monto,
              costo_unitario: monto.nullish(),
            }),
          )
          .min(1),
      }),
    )
    .default([]),
  cobros: z
    .array(
      z.object({
        clave,
        cliente: clave,
        fecha,
        monto: monto.positive(),
        medio: z.enum(["transferencia", "efectivo", "otro"]),
        referencia: z.string().max(80).nullish(),
        notas: z.string().max(500).nullish(),
      }),
    )
    .default([]),
  egresos: z
    .array(
      z.object({
        clave,
        fecha,
        categoria: z.enum([
          "proveedor",
          "combustible",
          "envases",
          "colaboradores",
          "otros",
          "retiro_socio",
        ]),
        proveedor: clave.nullish(),
        monto: monto.positive(),
        medio: z.enum(["transferencia", "efectivo", "otro"]),
        descripcion: z.string().max(200).nullish(),
      }),
    )
    .default([]),
});

export type ArchivoImportacion = z.infer<typeof esquemaImportacion>;

export type ResultadoImportacion = {
  proveedores_nuevos: number;
  proveedores_existentes: number;
  clientes_nuevos: number;
  clientes_existentes: number;
  productos_nuevos: number;
  productos_existentes: number;
  pedidos_nuevos: number;
  pedidos_ya_importados: number;
  pedidos_monto: number;
  cobros_nuevos: number;
  cobros_ya_importados: number;
  cobros_monto: number;
  egresos_nuevos: number;
  egresos_ya_importados: number;
  egresos_monto: number;
};

/** Lee el texto del archivo. Devuelve los datos o un mensaje para el dueño. */
export function leerArchivoImportacion(
  texto: string,
): { datos: ArchivoImportacion } | { error: string } {
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return { error: "El archivo no se puede leer. Usá el que armó Claude desde la planilla." };
  }
  const r = esquemaImportacion.safeParse(crudo);
  if (!r.success) {
    const problema = r.error.issues[0];
    const donde = problema?.path.slice(0, 2).join(" ") ?? "";
    return { error: `El archivo tiene un dato que no corresponde${donde ? ` (${donde})` : ""}.` };
  }
  return { datos: r.data };
}

/** La base devuelve la vista previa en el mensaje: "VISTA_PREVIA {…}". */
export function leerVistaPrevia(mensaje: string): ResultadoImportacion | null {
  const m = /VISTA_PREVIA (\{.*\})/s.exec(mensaje);
  if (!m) return null;
  try {
    return JSON.parse(m[1]!) as ResultadoImportacion;
  } catch {
    return null;
  }
}
