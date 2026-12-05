"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { esquemaProducto, leerFormularioProducto } from "./validation";

export type EstadoFormulario = { error?: string; campo?: string };

function primerError(error: z.ZodError): EstadoFormulario {
  const issue = error.issues[0];
  return { error: issue?.message ?? "Revisá los datos.", campo: issue?.path[0]?.toString() };
}

function mensajeBase(mensaje: string): string {
  if (/nombre_unidad_unico/.test(mensaje)) return "Ya existe un producto con ese nombre y unidad.";
  if (/permission|row-level|permiso/i.test(mensaje)) return "No tenés permiso para hacer esto.";
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

export async function crearProducto(
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("productos.crear");
  if ("error" in acceso) return acceso;
  const clave = z.uuid().safeParse(datos.get("clave"));
  const resultado = esquemaProducto.safeParse(leerFormularioProducto(datos));
  if (!resultado.success) return primerError(resultado.error);

  const supabase = await clienteSupabase();
  const { data: id, error } = await supabase.rpc("crear_producto", {
    p_clave: clave.success ? clave.data : randomUUID(),
    p_datos: resultado.data,
  });
  if (error || !id) return { error: mensajeBase(error?.message ?? "") };
  revalidatePath("/productos");
  redirect(`/productos?guardado=${encodeURIComponent(resultado.data.nombre)}`);
}

export async function editarProducto(
  id: string,
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("productos.editar");
  const accesoPrecio = await verificarPermiso("productos.precios");
  if ("error" in acceso && "error" in accesoPrecio) return acceso;
  const resultado = esquemaProducto.safeParse(leerFormularioProducto(datos));
  if (!resultado.success) return primerError(resultado.error);

  const supabase = await clienteSupabase();
  const { error, count } = await supabase
    .from("productos")
    .update(resultado.data, { count: "exact" })
    .eq("id", id);
  if (error || count === 0) return { error: mensajeBase(error?.message ?? "permiso") };
  revalidatePath("/productos");
  redirect(`/productos/${id}?guardado=1`);
}

export async function desactivarProducto(
  id: string,
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("productos.desactivar");
  if ("error" in acceso) return acceso;
  const motivo = z.string().trim().min(3).max(300).safeParse(datos.get("motivo"));
  if (!motivo.success) return { error: "Escribí el motivo (mínimo 3 letras)." };
  const supabase = await clienteSupabase();
  const { error } = await supabase
    .from("productos")
    .update({ activo: false, motivo_baja: motivo.data })
    .eq("id", id);
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/productos");
  redirect(`/productos/${id}`);
}

export async function reactivarProducto(id: string): Promise<void> {
  const acceso = await verificarPermiso("productos.desactivar");
  if ("error" in acceso) return;
  const supabase = await clienteSupabase();
  await supabase.from("productos").update({ activo: true }).eq("id", id);
  revalidatePath("/productos");
  redirect(`/productos/${id}`);
}
