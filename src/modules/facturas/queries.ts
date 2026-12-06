import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";

export type Factura = {
  id: string;
  numero: string;
  fecha: string;
  monto: number;
  con_nombre: boolean;
  pdf: string | null;
  notas: string | null;
  estado: "vigente" | "anulada";
  motivo_anulacion: string | null;
  cliente: { id: string; nombre: string; documento: string | null; razon_social: string | null };
  pedido: { id: string; numero: string; fecha_entrega: string } | null;
};

const COLUMNAS =
  "id, numero, fecha, monto, con_nombre, pdf, notas, estado, motivo_anulacion, cliente:clientes!cliente_id(id, nombre, documento, razon_social), pedido:pedidos!pedido_id(id, numero, fecha_entrega)";

export async function listarFacturas(opciones: { clienteId?: string; limite?: number } = {}) {
  const supabase = await clienteSupabase();
  let consulta = supabase.from("facturas").select(COLUMNAS);
  if (opciones.clienteId) consulta = consulta.eq("cliente_id", opciones.clienteId);
  const { data, error } = await consulta
    .order("fecha", { ascending: false })
    .order("numero", { ascending: false })
    .limit(opciones.limite ?? 100);
  if (error) throw new Error(`No se pudo leer las facturas: ${error.message}`);
  return ((data ?? []) as unknown as Factura[]).map((f) => ({ ...f, monto: Number(f.monto) }));
}

export async function obtenerFactura(id: string): Promise<Factura | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await clienteSupabase();
  const { data } = await supabase.from("facturas").select(COLUMNAS).eq("id", id).maybeSingle();
  return data
    ? { ...(data as unknown as Factura), monto: Number((data as { monto: unknown }).monto) }
    : null;
}

export async function facturaDePedido(pedidoId: string) {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("facturas")
    .select("id, numero")
    .eq("pedido_id", pedidoId)
    .eq("estado", "vigente")
    .maybeSingle();
  return data as { id: string; numero: string } | null;
}

/** Pedidos con precios cerrados que todavía no tienen factura (de clientes que la piden primero). */
export async function pedidosSinFactura() {
  const supabase = await clienteSupabase();
  const [pedidos, facturas] = await Promise.all([
    supabase
      .from("pedidos")
      .select(
        "id, numero, fecha_entrega, total, cliente:clientes!cliente_id(id, nombre, requiere_factura)",
      )
      .not("cerrado_en", "is", null)
      .neq("estado", "anulado")
      .order("fecha_entrega", { ascending: false })
      .limit(300),
    supabase
      .from("facturas")
      .select("pedido_id")
      .eq("estado", "vigente")
      .not("pedido_id", "is", null)
      .limit(5000),
  ]);
  const conFactura = new Set((facturas.data ?? []).map((f) => f.pedido_id as string));
  type Fila = {
    id: string;
    numero: string;
    fecha_entrega: string;
    total: number;
    cliente: { id: string; nombre: string; requiere_factura: boolean };
  };
  return ((pedidos.data ?? []) as unknown as Fila[])
    .filter((p) => !conFactura.has(p.id))
    .map((p) => ({ ...p, total: Number(p.total) }))
    .sort((a, b) => Number(b.cliente.requiere_factura) - Number(a.cliente.requiere_factura));
}
