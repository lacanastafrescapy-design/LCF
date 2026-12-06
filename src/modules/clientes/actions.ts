"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { esquemaBaja, esquemaCliente, leerFormularioCliente } from "./validation";

export type EstadoFormulario = { error?: string; campo?: string };

function primerError(error: z.ZodError): EstadoFormulario {
  const issue = error.issues[0];
  return { error: issue?.message ?? "Revisá los datos.", campo: issue?.path[0]?.toString() };
}

function mensajeBase(mensaje: string): string {
  if (/permission|row-level|permiso/i.test(mensaje)) return "No tenés permiso para hacer esto.";
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

/** Alta de cliente. La clave de idempotencia viene del formulario: un doble envío crea uno solo. */
export async function crearCliente(
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("clientes.crear");
  if ("error" in acceso) return acceso;

  const clave = z.uuid().safeParse(datos.get("clave"));
  const resultado = esquemaCliente.safeParse(leerFormularioCliente(datos));
  if (!resultado.success) return primerError(resultado.error);

  const supabase = await clienteSupabase();
  const { data: id, error } = await supabase.rpc("crear_cliente", {
    p_clave: clave.success ? clave.data : randomUUID(),
    p_datos: resultado.data,
  });
  if (error || !id) return { error: mensajeBase(error?.message ?? "") };
  if (resultado.data.entregas_por_ciclo !== null) {
    await supabase
      .from("clientes")
      .update({ entregas_por_ciclo: resultado.data.entregas_por_ciclo })
      .eq("id", id);
  }

  revalidatePath("/clientes");
  redirect(`/clientes/${id}?nuevo=1`);
}

export async function editarCliente(
  id: string,
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("clientes.editar");
  if ("error" in acceso) return acceso;

  const resultado = esquemaCliente.safeParse(leerFormularioCliente(datos));
  if (!resultado.success) return primerError(resultado.error);

  const supabase = await clienteSupabase();
  const { error, count } = await supabase
    .from("clientes")
    .update(resultado.data, { count: "exact" })
    .eq("id", id);
  if (error || count === 0) return { error: mensajeBase(error?.message ?? "permiso") };

  revalidatePath("/clientes");
  redirect(`/clientes/${id}?guardado=1`);
}

export async function desactivarCliente(
  id: string,
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("clientes.desactivar");
  if ("error" in acceso) return acceso;

  const resultado = esquemaBaja.safeParse({ motivo: datos.get("motivo") });
  if (!resultado.success) return primerError(resultado.error);

  const supabase = await clienteSupabase();
  const { error } = await supabase
    .from("clientes")
    .update({ activo: false, motivo_baja: resultado.data.motivo })
    .eq("id", id);
  if (error) return { error: mensajeBase(error.message) };

  revalidatePath("/clientes");
  redirect(`/clientes/${id}`);
}

export async function reactivarCliente(id: string): Promise<void> {
  const acceso = await verificarPermiso("clientes.desactivar");
  if ("error" in acceso) return;
  const supabase = await clienteSupabase();
  await supabase.from("clientes").update({ activo: true }).eq("id", id);
  revalidatePath("/clientes");
  redirect(`/clientes/${id}`);
}
