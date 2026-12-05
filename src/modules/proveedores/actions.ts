"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { esFechaOperacionValida } from "@/lib/fechas";
import { normalizarTelefono } from "@/modules/clientes/rules";

export type EstadoProveedor = { error?: string };

function mensajeBase(mensaje: string): string {
  if (/permission|row-level|permiso/i.test(mensaje)) return "No tenés permiso para hacer esto.";
  if (/^[A-ZÁÉÍÓÚ][^_]*\.$/.test(mensaje) && !/violates|syntax|column/.test(mensaje))
    return mensaje;
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

const esquemaProveedor = z.object({
  nombre: z.string().trim().min(2, { message: "Escribí el nombre." }).max(120),
  telefono: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const t = normalizarTelefono(v);
      if (!t) {
        ctx.addIssue({ code: "custom", message: "El celular no parece válido. Ej.: 0981 123 456" });
        return z.NEVER;
      }
      return t;
    }),
  notas: z
    .string()
    .trim()
    .max(500)
    .transform((v) => (v === "" ? null : v)),
});

export async function crearProveedor(
  _: EstadoProveedor,
  datos: FormData,
): Promise<EstadoProveedor> {
  const acceso = await verificarPermiso("proveedores.editar");
  if ("error" in acceso) return acceso;
  const clave = z.uuid().safeParse(datos.get("clave"));
  const r = esquemaProveedor.safeParse({
    nombre: String(datos.get("nombre") ?? ""),
    telefono: String(datos.get("telefono") ?? ""),
    notas: String(datos.get("notas") ?? ""),
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá los datos." };
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("crear_proveedor", {
    p_clave: clave.success ? clave.data : randomUUID(),
    p_datos: r.data,
  });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/compras");
  redirect("/compras?proveedor=1");
}

export async function armarPedidoProveedor(
  _: EstadoProveedor,
  datos: FormData,
): Promise<EstadoProveedor> {
  const acceso = await verificarPermiso("proveedores.pedir");
  if ("error" in acceso) return acceso;
  const clave = z.uuid().safeParse(datos.get("clave"));
  const proveedor = z.uuid().safeParse(datos.get("proveedor"));
  const fecha = String(datos.get("fecha") ?? "");
  if (!proveedor.success) return { error: "Elegí el proveedor." };
  if (!esFechaOperacionValida(fecha)) return { error: "Elegí la fecha de entrega." };
  const supabase = await clienteSupabase();
  const { data: id, error } = await supabase.rpc("armar_pedido_proveedor", {
    p_clave: clave.success ? clave.data : randomUUID(),
    p_proveedor: proveedor.data,
    p_fecha: fecha,
  });
  if (error || !id) return { error: mensajeBase(error?.message ?? "") };
  revalidatePath("/compras");
  revalidatePath("/pedidos");
  revalidatePath("/");
  redirect(`/compras/${id}?nuevo=1`);
}
