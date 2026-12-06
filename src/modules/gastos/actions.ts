"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { revisarArchivo } from "@/lib/archivos";
import { esquemaAnulacion } from "@/modules/cobros/validation";
import { esquemaEgreso } from "./validation";

export type EstadoEgreso = { error?: string };

function mensajeBase(mensaje: string): string {
  if (/permission|row-level|permiso/i.test(mensaje)) return "No tenés permiso para hacer esto.";
  if (/^[A-ZÁÉÍÓÚ][^_]*\.$/.test(mensaje) && !/violates|syntax|column/.test(mensaje))
    return mensaje;
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

export async function registrarEgreso(_: EstadoEgreso, datos: FormData): Promise<EstadoEgreso> {
  const acceso = await verificarPermiso("gastos.registrar");
  if ("error" in acceso) return acceso;
  const claveLeida = z.uuid().safeParse(datos.get("clave"));
  const clave = claveLeida.success ? claveLeida.data : randomUUID();
  const r = esquemaEgreso.safeParse({
    categoria: String(datos.get("categoria") ?? ""),
    proveedor_id: String(datos.get("proveedor_id") ?? ""),
    monto: String(datos.get("monto") ?? ""),
    fecha: String(datos.get("fecha") ?? ""),
    medio: String(datos.get("medio") ?? "efectivo"),
    descripcion: String(datos.get("descripcion") ?? ""),
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá los datos." };

  const supabase = await clienteSupabase();
  let comprobante: string | null = null;
  const archivo = datos.get("comprobante");
  if (archivo instanceof File && archivo.size > 0) {
    const revision = revisarArchivo(archivo);
    if ("error" in revision) return revision;
    comprobante = `egresos/${clave}.${revision.extension}`;
    const { error } = await supabase.storage
      .from("documentos")
      .upload(comprobante, archivo, { contentType: archivo.type, upsert: false });
    if (error && !/exists|duplicate/i.test(error.message)) {
      return { error: "No se pudo subir el comprobante. Probá de nuevo." };
    }
  }

  const { data: id, error } = await supabase.rpc("registrar_egreso", {
    p_clave: clave,
    p_datos: { ...r.data, comprobante },
  });
  if (error || !id) return { error: mensajeBase(error?.message ?? "") };
  revalidatePath("/gastos");
  revalidatePath("/");
  redirect(`/gastos/${id}?nuevo=1`);
}

export async function anularEgreso(
  id: string,
  _: EstadoEgreso,
  datos: FormData,
): Promise<EstadoEgreso> {
  const acceso = await verificarPermiso("gastos.anular");
  if ("error" in acceso) return acceso;
  const r = esquemaAnulacion.safeParse({ motivo: String(datos.get("motivo") ?? "") });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá el motivo." };
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("anular_egreso", { p_id: id, p_motivo: r.data.motivo });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/gastos");
  revalidatePath("/");
  redirect(`/gastos/${id}`);
}
