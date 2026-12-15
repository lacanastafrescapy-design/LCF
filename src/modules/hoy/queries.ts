import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import { pedidosDelDia, type Pedido } from "@/modules/pedidos/queries";
import { lesTocaSinPedido, ordenarParaElDia, type ClienteConDias } from "./rules";

export type PedidoDeHoy = Pedido & {
  /** Lo que falta cobrar de este pedido; null si el usuario no puede ver cobros. */
  pendiente: number | null;
};

/**
 * Todo lo que muestra Hoy para una fecha, en paralelo: los pedidos con sus renglones, cuánto
 * falta cobrar de cada uno, los atrasados (solo si es hoy) y a quién le toca recibir ese día.
 */
export async function datosDelDia(fecha: string, hoy: string, verCobros: boolean) {
  const supabase = await clienteSupabase();
  const [pedidos, clientes, atrasados] = await Promise.all([
    pedidosDelDia(fecha),
    supabase
      .from("clientes")
      .select("id, nombre, zona, telefono, dias_pedido, activo")
      .eq("activo", true)
      .not("dias_pedido", "is", null)
      .limit(2000),
    fecha === hoy
      ? supabase
          .from("pedidos")
          .select("id, numero, fecha_entrega, total, cliente:clientes!cliente_id(nombre)")
          .in("estado", ["tomado", "confirmado"])
          .lt("fecha_entrega", hoy)
          .order("fecha_entrega")
          .limit(30)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  const pendientes = new Map<string, number>();
  if (verCobros && pedidos.length > 0) {
    const { data } = await supabase
      .from("cobranza_pedidos")
      .select("pedido_id, pendiente")
      .in(
        "pedido_id",
        pedidos.map((p) => p.id),
      );
    for (const f of data ?? []) pendientes.set(f.pedido_id as string, Number(f.pendiente));
  }

  const conPedido = new Set(pedidos.map((p) => p.cliente.id));
  return {
    pedidos: ordenarParaElDia(pedidos).map((p): PedidoDeHoy => ({
      ...p,
      pendiente: verCobros ? (pendientes.get(p.id) ?? 0) : null,
    })),
    lesToca: lesTocaSinPedido(
      ((clientes.data ?? []) as ClienteConDias[]).map((c) => ({
        ...c,
        dias_pedido: (c.dias_pedido ?? []).map(Number),
      })),
      fecha,
      conPedido,
    ),
    atrasados: ((atrasados.data ?? []) as Record<string, unknown>[]).map((p) => ({
      id: p.id as string,
      numero: p.numero as string,
      fecha_entrega: p.fecha_entrega as string,
      total: Number(p.total),
      cliente: (p.cliente as { nombre: string } | null)?.nombre ?? "",
    })),
  };
}
