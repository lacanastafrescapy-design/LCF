"use server";

import { revalidatePath } from "next/cache";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import {
  TAMANIO_MAXIMO_IMPORTACION,
  leerArchivoImportacion,
  leerVistaPrevia,
  type ResultadoImportacion,
} from "./rules";

export type EstadoImportacion = {
  error?: string;
  vista?: ResultadoImportacion;
  hecho?: ResultadoImportacion;
};

/**
 * Con `confirmar` en falso solo muestra lo que entraría (la base hace todo y lo deshace).
 * Con verdadero guarda. Importar dos veces el mismo archivo no duplica nada.
 */
export async function importarPlanilla(
  texto: string,
  confirmar: boolean,
): Promise<EstadoImportacion> {
  const acceso = await verificarPermiso("datos.importar");
  if ("error" in acceso) return acceso;
  if (texto.length > TAMANIO_MAXIMO_IMPORTACION)
    return { error: "El archivo es demasiado grande." };
  const lectura = leerArchivoImportacion(texto);
  if ("error" in lectura) return lectura;

  const supabase = await clienteSupabase();
  const { data, error } = await supabase.rpc("importar_planilla", {
    p_datos: lectura.datos,
    p_confirmar: confirmar,
  });

  if (!confirmar) {
    const vista = error ? leerVistaPrevia(error.message) : null;
    if (vista) return { vista };
    return { error: mensajeError(error?.message) };
  }
  if (error) return { error: mensajeError(error.message) };
  revalidatePath("/", "layout");
  return { hecho: data as ResultadoImportacion };
}

function mensajeError(mensaje: string | undefined): string {
  if (!mensaje) return "No se pudo importar. Probá de nuevo en un momento.";
  if (/permission denied|row-level|permiso/i.test(mensaje))
    return "No tenés permiso para importar.";
  // Los mensajes propios de la base ya están en español y dicen qué fila falla.
  if (/^(El|La|Los|Las) /.test(mensaje)) return mensaje;
  console.error("importarPlanilla", mensaje);
  return `La base rechazó un dato del archivo. Pasale este detalle a Claude: ${mensaje.slice(0, 240)}`;
}
