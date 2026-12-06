"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { TAMANIO_MAXIMO_COMPROBANTE, TIPOS_COMPROBANTE } from "./rules";
import { esquemaAnulacion, esquemaCobro } from "./validation";

export type EstadoCobro = { error?: string };

function mensajeBase(mensaje: string): string {
  if (/permission|row-level|permiso/i.test(mensaje)) return "No tenés permiso para hacer esto.";
  if (/^[A-ZÁÉÍÓÚ][^_]*\.$/.test(mensaje) && !/violates|syntax|column/.test(mensaje))
    return mensaje;
  if (/cobros_transferencia_identificada/.test(mensaje))
    return "En una transferencia cargá el número de operación o la foto del comprobante.";
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

export async function registrarCobro(_: EstadoCobro, datos: FormData): Promise<EstadoCobro> {
  const acceso = await verificarPermiso("cobros.registrar");
  if ("error" in acceso) return acceso;

  const claveLeida = z.uuid().safeParse(datos.get("clave"));
  const clave = claveLeida.success ? claveLeida.data : randomUUID();
  const r = esquemaCobro.safeParse({
    cliente_id: String(datos.get("cliente_id") ?? ""),
    monto: String(datos.get("monto") ?? ""),
    fecha: String(datos.get("fecha") ?? ""),
    medio: String(datos.get("medio") ?? "transferencia"),
    referencia: String(datos.get("referencia") ?? ""),
    notas: String(datos.get("notas") ?? ""),
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá los datos." };

  const supabase = await clienteSupabase();
  let comprobante: string | null = null;
  const archivo = datos.get("comprobante");
  if (archivo instanceof File && archivo.size > 0) {
    const extension = TIPOS_COMPROBANTE[archivo.type as keyof typeof TIPOS_COMPROBANTE];
    if (!extension) return { error: "El comprobante tiene que ser una foto (JPG, PNG) o un PDF." };
    if (archivo.size > TAMANIO_MAXIMO_COMPROBANTE)
      return { error: "El comprobante pesa más de 5 MB. Probá con una captura de pantalla." };
    // La ruta usa la clave del formulario: si se reenvía, es el mismo archivo.
    comprobante = `${r.data.cliente_id}/${clave}.${extension}`;
    const { error } = await supabase.storage
      .from("comprobantes")
      .upload(comprobante, archivo, { contentType: archivo.type, upsert: false });
    if (error && !/exists|duplicate/i.test(error.message)) {
      return { error: "No se pudo subir el comprobante. Probá de nuevo." };
    }
  }

  const { data: id, error } = await supabase.rpc("registrar_cobro", {
    p_clave: clave,
    p_datos: { ...r.data, comprobante },
  });
  if (error || !id) return { error: mensajeBase(error?.message ?? "") };

  revalidatePath("/cobros");
  revalidatePath("/");
  revalidatePath(`/clientes/${r.data.cliente_id}`);
  redirect(`/cobros/${id}?nuevo=1`);
}

export async function anularCobro(
  id: string,
  _: EstadoCobro,
  datos: FormData,
): Promise<EstadoCobro> {
  const acceso = await verificarPermiso("cobros.anular");
  if ("error" in acceso) return acceso;
  const r = esquemaAnulacion.safeParse({ motivo: String(datos.get("motivo") ?? "") });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá el motivo." };
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("anular_cobro", { p_id: id, p_motivo: r.data.motivo });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/cobros");
  revalidatePath("/");
  redirect(`/cobros/${id}`);
}
