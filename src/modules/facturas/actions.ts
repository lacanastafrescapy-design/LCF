"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { revisarArchivo } from "@/lib/archivos";
import { esquemaAnulacion } from "@/modules/cobros/validation";
import { esFechaOperacionValida } from "@/lib/fechas";
import { esquemaFactura } from "./validation";
import { nombreArchivoFactura, normalizarNumeroFactura } from "./rules";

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

const esquemaEmitida = z.object({
  numero: z.string().transform((v, ctx) => {
    const n = normalizarNumeroFactura(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "El número de factura no es válido." });
      return z.NEVER;
    }
    return n;
  }),
  cdc: z.string().regex(/^\d{44}$/, "El código de la factura (CDC) no es válido."),
  cliente_id: z.uuid({ message: "Falta el cliente." }),
  pedido_id: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.uuid().nullable()),
  fecha: z.string().refine((f) => esFechaOperacionValida(f), { message: "La fecha no es válida." }),
  monto: z.coerce.number().int().positive().max(1_000_000_000_000),
  receptor: z.string().trim().min(2).max(160),
});

export type ResultadoEmitida =
  | { ok: true; id: string; nombre: string; yaEstaba: boolean; driveId: string | null }
  | { ok: false; error: string };

/**
 * Guarda una factura recién emitida en e-Kuatia'i (la trae el marcador "LCF Facturar"):
 * sube el PDF a Storage y la registra. La clave de idempotencia es el CDC, así que tocar dos
 * veces no la duplica.
 */
export async function guardarFacturaEmitida(datos: FormData): Promise<ResultadoEmitida> {
  const acceso = await verificarPermiso("facturas.registrar");
  if ("error" in acceso) return { ok: false, error: acceso.error ?? "No tenés permiso." };
  const r = esquemaEmitida.safeParse({
    numero: String(datos.get("numero") ?? ""),
    cdc: String(datos.get("cdc") ?? ""),
    cliente_id: String(datos.get("cliente_id") ?? ""),
    pedido_id: String(datos.get("pedido_id") ?? ""),
    fecha: String(datos.get("fecha") ?? ""),
    monto: String(datos.get("monto") ?? ""),
    receptor: String(datos.get("receptor") ?? ""),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Revisá los datos." };
  const archivo = datos.get("pdf");
  if (!(archivo instanceof File) || archivo.size === 0) {
    return { ok: false, error: "Falta el PDF de la factura." };
  }
  const revision = revisarArchivo(archivo, true);
  if ("error" in revision) return { ok: false, error: revision.error };

  const supabase = await clienteSupabase();
  const nombre = nombreArchivoFactura(r.data.fecha, r.data.receptor);
  const { data: existente } = await supabase
    .from("facturas")
    .select("id, drive_id")
    .eq("cdc", r.data.cdc)
    .maybeSingle();
  if (existente) {
    return {
      ok: true,
      id: existente.id as string,
      nombre,
      yaEstaba: true,
      driveId: (existente.drive_id as string | null) ?? null,
    };
  }
  if (r.data.pedido_id) {
    const { data: pedido } = await supabase
      .from("pedidos")
      .select("total")
      .eq("id", r.data.pedido_id)
      .maybeSingle();
    if (!pedido || Number(pedido.total) !== r.data.monto) {
      return {
        ok: false,
        error: "El total de la factura no coincide con el del pedido. Revisá antes de guardarla.",
      };
    }
  }

  const clave = claveDesdeCdc(r.data.cdc);
  const pdf = `facturas/${randomUUID()}.pdf`;
  const { error: errorPdf } = await supabase.storage
    .from("documentos")
    .upload(pdf, archivo, { contentType: "application/pdf", upsert: false });
  if (errorPdf) return { ok: false, error: "No se pudo subir el PDF. Probá de nuevo." };
  const { data: id, error } = await supabase.rpc("registrar_factura", {
    p_clave: clave,
    p_datos: { ...r.data, con_nombre: true, pdf, notas: null },
  });
  if (error || !id) return { ok: false, error: mensajeBase(error?.message ?? "") };
  revalidatePath("/facturas");
  if (r.data.pedido_id) revalidatePath(`/pedidos/${r.data.pedido_id}`);
  return { ok: true, id: id as string, nombre, yaEstaba: false, driveId: null };
}

/** UUID fijo a partir del CDC: la misma factura siempre usa la misma clave y el mismo PDF. */
function claveDesdeCdc(cdc: string): string {
  const h = createHash("sha256").update(`lcf-factura:${cdc}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Anota el archivo de Drive donde quedó el PDF. */
export async function marcarFacturaEnDrive(
  id: string,
  driveId: string,
): Promise<{ error?: string }> {
  const acceso = await verificarPermiso("facturas.registrar");
  if ("error" in acceso) return acceso;
  if (!z.uuid().safeParse(id).success || !/^[A-Za-z0-9_-]{10,200}$/.test(driveId)) {
    return { error: "Datos inválidos." };
  }
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("marcar_factura_en_drive", {
    p_id: id,
    p_drive_id: driveId,
  });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath(`/facturas/${id}`);
  return {};
}
