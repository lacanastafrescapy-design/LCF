import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import type { Actividad, RenglonVendido, VentaEntregada } from "./rules";

/** Todo lo que necesita el Inicio, en paralelo. Lo que el usuario no puede ver llega vacío. */
export async function datosInicio(
  hoy: string,
  desdeVentas: string,
  desdeMes: string,
  manana: string,
) {
  const supabase = await clienteSupabase();
  const [pendientes, entregados, renglones, actividad, sinCerrar] = await Promise.all([
    supabase
      .from("pedidos")
      .select("id, fecha_entrega, total")
      .in("estado", ["tomado", "confirmado"])
      .lte("fecha_entrega", manana),
    supabase
      .from("pedidos")
      .select("fecha_entrega, total, subtotal, costo, costo_completo")
      .neq("estado", "anulado")
      .not("cerrado_en", "is", null)
      .gte("fecha_entrega", desdeVentas)
      .lte("fecha_entrega", hoy),
    supabase
      .from("pedido_renglones")
      .select("descripcion, subtotal, pedido:pedidos!inner(estado, fecha_entrega, cerrado_en)")
      .eq("activo", true)
      .neq("pedido.estado", "anulado")
      .not("pedido.cerrado_en", "is", null)
      .gte("pedido.fecha_entrega", desdeMes)
      .limit(5000),
    supabase
      .from("actividad_clientes")
      .select("id, nombre, telefono, zona, ultimo_pedido, cantidad_pedidos")
      .limit(2000),
    supabase
      .from("pedidos")
      .select("id, numero, fecha_entrega, total, cliente:clientes!cliente_id(nombre)")
      .neq("estado", "anulado")
      .is("cerrado_en", null)
      .lte("fecha_entrega", hoy)
      .order("fecha_entrega")
      .limit(20),
  ]);

  const num = (v: unknown) => Number(v ?? 0);
  return {
    pendientes: (pendientes.data ?? []).map((p) => ({
      fecha_entrega: p.fecha_entrega as string,
      total: num(p.total),
    })),
    entregados: (entregados.data ?? []).map((p): VentaEntregada => ({
      fecha_entrega: p.fecha_entrega as string,
      total: num(p.total),
      subtotal: num(p.subtotal),
      costo: num(p.costo),
      costo_completo: Boolean(p.costo_completo),
    })),
    sinCerrar: (sinCerrar.data ?? []).map((p) => ({
      id: p.id as string,
      numero: p.numero as string,
      fecha_entrega: p.fecha_entrega as string,
      total: num(p.total),
      cliente: ((p.cliente as unknown as { nombre: string } | null)?.nombre ?? "") as string,
    })),
    renglones: (renglones.data ?? []).map((r): RenglonVendido => ({
      descripcion: r.descripcion as string,
      subtotal: num(r.subtotal),
    })),
    actividad: (actividad.data ?? []).map((c): Actividad => ({
      ...(c as Actividad),
      cantidad_pedidos: num(c.cantidad_pedidos),
    })),
  };
}
