"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { esquemaPedido } from "./validation";
import { NOTA_PEDIDO_FIJO, PRODUCTO_PRESUPUESTO, claveFija } from "./fijos";
import { empresasFijasDelDia } from "./queries";
import { esFechaOperacionValida, hoyEnParaguay } from "@/lib/fechas";
import {
  INSTRUCCION_FOTO,
  MODELO_FOTO,
  TOPE_FOTO,
  limpiarTranscripcion,
  textoDeRespuesta,
} from "./foto";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export type EstadoFormulario = { error?: string };

function leerJson(datos: FormData): unknown {
  try {
    return JSON.parse(String(datos.get("datos") ?? ""));
  } catch {
    return null;
  }
}

/** Los mensajes de la base ya están en español; se muestran salvo errores técnicos. */
function mensajeBase(mensaje: string): string {
  if (/permission denied|row-level/i.test(mensaje)) return "No tenés permiso para hacer esto.";
  if (/^[A-ZÁÉÍÓÚ][^_]*\.$/.test(mensaje) && !/violates|syntax|column/.test(mensaje))
    return mensaje;
  if (/anterior al inicio|entrega_posterior/.test(mensaje))
    return "La fecha de entrega no puede ser anterior a hoy.";
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

export async function crearPedido(_: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("pedidos.crear");
  if ("error" in acceso) return acceso;
  const clave = z.uuid().safeParse(datos.get("clave"));
  const resultado = esquemaPedido.safeParse(leerJson(datos));
  if (!resultado.success)
    return { error: resultado.error.issues[0]?.message ?? "Revisá los datos." };

  const supabase = await clienteSupabase();
  const { data: id, error } = await supabase.rpc("crear_pedido", {
    p_clave: clave.success ? clave.data : randomUUID(),
    p_datos: resultado.data,
  });
  if (error || !id) return { error: mensajeBase(error?.message ?? "") };
  revalidatePath("/pedidos");
  revalidatePath("/");
  redirect(`/pedidos/${id}?nuevo=1`);
}

export async function actualizarPedido(
  id: string,
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("pedidos.editar");
  if ("error" in acceso) return acceso;
  const resultado = esquemaPedido.safeParse(leerJson(datos));
  if (!resultado.success)
    return { error: resultado.error.issues[0]?.message ?? "Revisá los datos." };

  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("actualizar_pedido", { p_id: id, p_datos: resultado.data });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/pedidos");
  revalidatePath("/");
  redirect(`/pedidos/${id}?guardado=1`);
}

const PERMISO_ESTADO = {
  confirmado: "pedidos.editar",
  entregado: "pedidos.entregar",
  anulado: "pedidos.anular",
} as const;

export async function cambiarEstado(
  id: string,
  estado: keyof typeof PERMISO_ESTADO,
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso(PERMISO_ESTADO[estado]);
  if ("error" in acceso) return acceso;
  const motivo = estado === "anulado" ? String(datos.get("motivo") ?? "").trim() : null;
  if (estado === "anulado" && (!motivo || motivo.length < 3)) {
    return { error: "Escribí el motivo (mínimo 3 letras)." };
  }
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("cambiar_estado_pedido", {
    p_id: id,
    p_estado: estado,
    p_motivo: motivo,
  });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/pedidos");
  revalidatePath("/");
  redirect(`/pedidos/${id}`);
}

/** Fija los precios definitivos. Después se manda el detalle al cliente. */
export async function cerrarPedido(id: string): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("pedidos.cerrar");
  if ("error" in acceso) return acceso;
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("cerrar_pedido", { p_id: id });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/pedidos");
  revalidatePath("/");
  redirect(`/pedidos/${id}?cerrado=1`);
}

export async function reabrirPedido(
  id: string,
  _: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("pedidos.reabrir");
  if ("error" in acceso) return acceso;
  const motivo = String(datos.get("motivo") ?? "").trim();
  if (motivo.length < 3) return { error: "Escribí el motivo (mínimo 3 letras)." };
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("reabrir_pedido", { p_id: id, p_motivo: motivo });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/pedidos");
  revalidatePath("/");
  redirect(`/pedidos/${id}`);
}

export type LecturaFoto = { texto?: string; error?: string };

/** Pasa a texto la foto de un pedido. No guarda nada: el texto vuelve al formulario para revisar. */
export async function leerFotoPedido(datos: FormData): Promise<LecturaFoto> {
  const acceso = await verificarPermiso("pedidos.crear");
  if ("error" in acceso) return acceso;
  const foto = datos.get("foto");
  if (!(foto instanceof File) || !foto.type.startsWith("image/"))
    return { error: "Elegí una foto del pedido." };
  if (foto.size > TOPE_FOTO) return { error: "La foto es muy pesada. Probá con otra." };

  type IA = { run(modelo: string, entrada: unknown): Promise<unknown> };
  let ia: IA | undefined;
  try {
    const { env } = await getCloudflareContext({ async: true });
    ia = (env as unknown as { AI?: IA }).AI;
  } catch {
    ia = undefined;
  }
  if (!ia) return { error: "La lectura de fotos todavía no está activada. Pegá el texto a mano." };

  const base64 = Buffer.from(await foto.arrayBuffer()).toString("base64");
  try {
    const respuesta = await ia.run(MODELO_FOTO, {
      messages: [
        { role: "system", content: INSTRUCCION_FOTO },
        {
          role: "user",
          content: [
            { type: "text", text: "Transcribí este pedido." },
            { type: "image_url", image_url: { url: `data:${foto.type};base64,${base64}` } },
          ],
        },
      ],
      max_tokens: 800,
      temperature: 0,
    });
    const texto = limpiarTranscripcion(textoDeRespuesta(respuesta));
    if (!texto) return { error: "No pude leer texto en la foto. Probá con una más clara." };
    return { texto };
  } catch (e) {
    console.error("leerFotoPedido", e);
    return { error: "No pude leer la foto ahora. Probá de nuevo o pegá el texto a mano." };
  }
}

export type ResultadoFijos = { creados?: number; error?: string };

/**
 * Crea los pedidos fijos de las empresas para una fecha de entrega: un renglón
 * "Pedido por presupuesto" con el monto de cada empresa. No duplica: saltea las que ya tienen
 * pedido ese día y usa una clave fija por empresa y fecha.
 */
export async function crearPedidosFijos(fecha: string): Promise<ResultadoFijos> {
  const acceso = await verificarPermiso("pedidos.crear");
  if ("error" in acceso) return acceso;
  if (!esFechaOperacionValida(fecha) || fecha < hoyEnParaguay())
    return { error: "Elegí una fecha de entrega de hoy en adelante." };

  const supabase = await clienteSupabase();
  const empresas = (await empresasFijasDelDia(fecha)).filter((e) => !e.pedido);
  if (empresas.length === 0) return { creados: 0 };

  const { data: existente, error: errorProducto } = await supabase
    .from("productos")
    .select("id")
    .eq("nombre", PRODUCTO_PRESUPUESTO.nombre)
    .eq("unidad", PRODUCTO_PRESUPUESTO.unidad)
    .limit(1)
    .maybeSingle();
  if (errorProducto) return { error: "No se pudo leer el catálogo. Probá de nuevo." };
  let producto = existente?.id as string | undefined;
  if (!producto) {
    const { data, error } = await supabase.rpc("crear_producto", {
      p_clave: await claveFija("producto", PRODUCTO_PRESUPUESTO.nombre),
      p_datos: PRODUCTO_PRESUPUESTO,
    });
    if (error || !data) return { error: mensajeBase(error?.message ?? "") };
    producto = data as string;
  }

  let creados = 0;
  for (const e of empresas) {
    const { error } = await supabase.rpc("crear_pedido", {
      p_clave: await claveFija(e.id, fecha),
      p_datos: {
        cliente_id: e.id,
        fecha_entrega: fecha,
        envio: 0,
        notas: NOTA_PEDIDO_FIJO,
        renglones: [{ producto_id: producto, cantidad: 1, precio_unitario: e.presupuesto_fijo }],
      },
    });
    if (error) {
      revalidatePath("/pedidos");
      return { creados, error: `${e.nombre}: ${mensajeBase(error.message)}` };
    }
    creados++;
  }
  revalidatePath("/pedidos");
  revalidatePath("/pedidos/fijos");
  revalidatePath("/");
  return { creados };
}
