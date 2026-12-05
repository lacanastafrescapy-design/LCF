"use server";

import { revalidatePath } from "next/cache";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { esquemaAjustes } from "./validation";

export type EstadoAjustes = { error?: string; ok?: boolean };

export async function guardarAjustes(_: EstadoAjustes, datos: FormData): Promise<EstadoAjustes> {
  const acceso = await verificarPermiso("ajustes.editar");
  if ("error" in acceso) return acceso;
  const r = esquemaAjustes.safeParse({
    margen_porcentaje: String(datos.get("margen_porcentaje") ?? ""),
    redondeo: String(datos.get("redondeo") ?? ""),
    hora_corte: String(datos.get("hora_corte") ?? ""),
    dias_reparto: datos.getAll("dias_reparto").map(Number),
    datos_transferencia: String(datos.get("datos_transferencia") ?? ""),
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Revisá los datos." };
  const supabase = await clienteSupabase();
  const { error, count } = await supabase
    .from("ajustes")
    .update(r.data, { count: "exact" })
    .eq("id", true);
  if (error || count === 0) return { error: "No se pudo guardar. Probá de nuevo." };
  revalidatePath("/", "layout");
  return { ok: true };
}
