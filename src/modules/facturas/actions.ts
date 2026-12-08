"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { revisarArchivo } from "@/lib/archivos";
import { esquemaAnulacion } from "@/modules/cobros/validation";
import { esquemaFactura } from "./validation";

export type EstadoFactura = { error?: string };

function mensajeBase(mensaje: string): string {
  if (/permission|row-level|permiso/i.test(mensaje)) return "No tenés permiso para hacer esto.";
  if (/^[A-ZÁÉÍÓÚ][^_]*\.$/.test(mensaje) && !/violates|syntax|column/.test(mensaje))
    return mensaje;
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

export async function registrarFactura(_: EstadoFactura, datos: FormData): Promise<EstadoFactura> {
  const acceso = await verificarPermiso("facturas.registrar");
  if ("error" in acceso) return acceso;
  const claveLeida = z.uuid().safeParse(datos.get("clave"));
  const clave = claveLeida.success ? claveLeida.data : randomUUID();
  const r = esquemaFactura.safeParse({
    numero: String(datos.get("numero") ?? ""),
    cliente_id: String(datos.get("cliente_id") ?? ""),
    pedido_id: String(datos.get("pedido_id") ?? ""),
    fecha: String(datos.get("fecha") ?? ""),
    monto: String(datos.get("monto") ?? ""),
    con_nombre: datos.get("con_nombre") !== "no",
    notas: String(datos.get("notas") ?? ""),
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá los datos." };

  const supabase = await clienteSupabase();
  let pdf: string | null = null;
  const archivo = datos.get("pdf");
  if (archivo instanceof File && archivo.size > 0) {
    const revision = revisarArchivo(archivo, true);
    if ("error" in revision) return revision;
    pdf = `facturas/${clave}.pdf`;
    const { error } = await supabase.storage
      .from("documentos")
      .upload(pdf, archivo, { contentType: "application/pdf", upsert: false });
    if (error && !/exists|duplicate/i.test(error.message)) {
      return { error: "No se pudo subir el PDF. Probá de nuevo." };
    }
  }

  const { data: id, error } = await supabase.rpc("registrar_factura", {
    p_clave: clave,
    p_datos: { ...r.data, pdf },
  });
  if (error || !id) return { error: mensajeBase(error?.message ?? "") };
  revalidatePath("/facturas");
  if (r.data.pedido_id) revalidatePath(`/pedidos/${r.data.pedido_id}`);
  redirect(`/facturas/${id}?nueva=1`);
}

export async function anularFactura(
  id: string,
  _: EstadoFactura,
  datos: FormData,
): Promise<EstadoFactura> {
  const acceso = await verificarPermiso("facturas.anular");
  if ("error" in acceso) return acceso;
  const r = esquemaAnulacion.safeParse({ motivo: String(datos.get("motivo") ?? "") });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá el motivo." };
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("anular_factura", { p_id: id, p_motivo: r.data.motivo });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/facturas");
  redirect(`/facturas/${id}`);
}
