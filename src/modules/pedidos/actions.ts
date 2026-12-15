"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { verificarPermiso } from "@/lib/sesion";
import { esquemaPedido } from "./validation";
import { UNIDADES, type Unidad } from "@/modules/productos/rules";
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

const esquemaNuevo = z.object({
  clave: z.uuid(),
  nombre: z
    .string()
    .trim()
    .min(2, { message: "Escribí el nombre de cada producto nuevo." })
    .max(80, { message: "El nombre de un producto nuevo es demasiado largo." }),
  unidad: z.enum(Object.keys(UNIDADES) as [Unidad], {
    message: "Elegí la unidad de cada producto nuevo.",
  }),
});

type Supabase = Awaited<ReturnType<typeof clienteSupabase>>;

/**
 * Los renglones que no estaban en el catálogo llegan con `nuevo`: se dan de alta como
 * producto (categoría "Otros", precio del renglón) y el renglón queda apuntando a él.
 * Si ya existe uno con ese nombre y unidad, se usa ese.
 */
async function resolverNuevos(
  supabase: Supabase,
  json: unknown,
): Promise<{ json: unknown } | { error: string }> {
  const renglones = (json as { renglones?: unknown[] } | null)?.renglones;
  if (!Array.isArray(renglones) || !renglones.some((r) => (r as { nuevo?: unknown })?.nuevo))
    return { json };
  const acceso = await verificarPermiso("productos.crear");
  if ("error" in acceso) return { error: "No tenés permiso para agregar productos nuevos." };
  const resueltos = [];
  for (const crudo of renglones) {
    const { nuevo, ...renglon } = crudo as Record<string, unknown> & { nuevo?: unknown };
    if (!nuevo) {
      resueltos.push(renglon);
      continue;
    }
    const n = esquemaNuevo.safeParse(nuevo);
    if (!n.success) return { error: n.error.issues[0]?.message ?? "Revisá los productos nuevos." };
    const precio = typeof renglon.precio_unitario === "number" ? renglon.precio_unitario : 0;
    const { data: id, error } = await supabase.rpc("crear_producto", {
      p_clave: n.data.clave,
      p_datos: {
        nombre: n.data.nombre,
        categoria: "otros",
        unidad: n.data.unidad,
        precio: Math.max(0, precio),
        notas: "Agregado desde un pedido.",
      },
    });
    let productoId = id as string | null;
    if (error || !productoId) {
      const { data: existente } = await supabase
        .from("productos")
        .select("id")
        .ilike("nombre", n.data.nombre.replace(/[%_\\]/g, "\\$&"))
        .eq("unidad", n.data.unidad)
        .limit(1)
        .maybeSingle();
      if (!existente) return { error: mensajeBase(error?.message ?? "") };
      productoId = existente.id as string;
    }
    resueltos.push({ ...renglon, producto_id: productoId });
  }
  return { json: { ...(json as object), renglones: resueltos } };
}

export async function crearPedido(_: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const acceso = await verificarPermiso("pedidos.crear");
  if ("error" in acceso) return acceso;
  const clave = z.uuid().safeParse(datos.get("clave"));
  const supabase = await clienteSupabase();
  const conNuevos = await resolverNuevos(supabase, leerJson(datos));
  if ("error" in conNuevos) return conNuevos;
  const resultado = esquemaPedido.safeParse(conNuevos.json);
  if (!resultado.success)
    return { error: resultado.error.issues[0]?.message ?? "Revisá los datos." };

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
  const supabase = await clienteSupabase();
  const conNuevos = await resolverNuevos(supabase, leerJson(datos));
  if ("error" in conNuevos) return conNuevos;
  const resultado = esquemaPedido.safeParse(conNuevos.json);
  if (!resultado.success)
    return { error: resultado.error.issues[0]?.message ?? "Revisá los datos." };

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

/**
 * Cambio de estado de un toque desde Hoy (Confirmar o ✓ Entregado): no cambia de pantalla,
 * solo refresca los datos. La base valida el paso y el permiso igual que en el detalle.
 */
export async function cambiarEstadoRapido(
  id: string,
  estado: "confirmado" | "entregado",
): Promise<EstadoFormulario> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Pedido inválido." };
  const acceso = await verificarPermiso(PERMISO_ESTADO[estado]);
  if ("error" in acceso) return acceso;
  const supabase = await clienteSupabase();
  const { error } = await supabase.rpc("cambiar_estado_pedido", {
    p_id: id,
    p_estado: estado,
    p_motivo: null,
  });
  if (error) return { error: mensajeBase(error.message) };
  revalidatePath("/pedidos");
  revalidatePath("/");
  return {};
}

export type AyudaNuevoPedido = {
  /** Último pedido no anulado del cliente, para repetirlo con un toque. */
  ultimo: {
    numero: string;
    fecha_entrega: string;
    renglones: {
      producto_id: string;
      descripcion: string;
      unidad: string;
      cantidad: number;
      precio_unitario: number;
    }[];
  } | null;
  /** Pedidos que el cliente ya tiene para esa fecha de entrega (aviso de duplicado). */
  mismoDia: { id: string; numero: string }[];
};

/** Lo que ayuda a cargar rápido: repetir el último pedido y avisar si ya hay uno ese día. */
export async function ayudaNuevoPedido(
  clienteId: string,
  fechaEntrega: string,
): Promise<AyudaNuevoPedido> {
  const vacio = { ultimo: null, mismoDia: [] };
  if (!/^[0-9a-f-]{36}$/i.test(clienteId) || !/^\d{4}-\d{2}-\d{2}$/.test(fechaEntrega))
    return vacio;
  const acceso = await verificarPermiso("pedidos.crear");
  if ("error" in acceso) return vacio;
  const supabase = await clienteSupabase();
  const [ultimo, mismoDia] = await Promise.all([
    supabase
      .from("pedidos")
      .select(
        "numero, fecha_entrega, renglones:pedido_renglones(producto_id, descripcion, unidad, cantidad, precio_unitario, orden, activo)",
      )
      .eq("cliente_id", clienteId)
      .neq("estado", "anulado")
      .order("fecha_entrega", { ascending: false })
      .order("creado_en", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("pedidos")
      .select("id, numero")
      .eq("cliente_id", clienteId)
      .eq("fecha_entrega", fechaEntrega)
      .neq("estado", "anulado")
      .limit(5),
  ]);
  type Fila = {
    producto_id: string;
    descripcion: string;
    unidad: string;
    cantidad: number;
    precio_unitario: number;
    orden: number;
    activo: boolean;
  };
  const u = ultimo.data as { numero: string; fecha_entrega: string; renglones: Fila[] } | null;
  return {
    ultimo: u
      ? {
          numero: u.numero,
          fecha_entrega: u.fecha_entrega,
          renglones: u.renglones
            .filter((r) => r.activo)
            .sort((a, b) => a.orden - b.orden)
            .map((r) => ({
              producto_id: r.producto_id,
              descripcion: r.descripcion,
              unidad: r.unidad,
              cantidad: Number(r.cantidad),
              precio_unitario: Number(r.precio_unitario),
            })),
        }
      : null,
    mismoDia: (mismoDia.data ?? []) as { id: string; numero: string }[],
  };
}
