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
  cdc: string | null;
  receptor: string | null;
  drive_id: string | null;
  estado: "vigente" | "anulada";
  motivo_anulacion: string | null;
  cliente: { id: string; nombre: string; documento: string | null; razon_social: string | null };
  pedido: { id: string; numero: string; fecha_entrega: string } | null;
};

const COLUMNAS =
  "id, numero, fecha, monto, con_nombre, pdf, notas, cdc, receptor, drive_id, estado, motivo_anulacion, cliente:clientes!cliente_id(id, nombre, documento, razon_social), pedido:pedidos!pedido_id(id, numero, fecha_entrega)";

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

export type PedidoParaFacturar = {
  id: string;
  numero: string;
  fecha_entrega: string;
  total: number;
  envio: number;
  cliente: {
    id: string;
    nombre: string;
    documento: string | null;
    razon_social: string | null;
    requiere_factura: boolean;
  };
  renglones: { descripcion: string; unidad: string; cantidad: number; precio_unitario: number }[];
};

/** Pedidos cerrados sin factura, con sus renglones, para llenar e-Kuatia'i. */
export async function pedidosParaFacturar(): Promise<PedidoParaFacturar[]> {
  const pendientes = await pedidosSinFactura();
  const ids = pendientes.slice(0, 60).map((p) => p.id);
  if (ids.length === 0) return [];
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("pedidos")
    .select(
      "id, numero, fecha_entrega, total, envio, cliente:clientes!cliente_id(id, nombre, documento, razon_social, requiere_factura), renglones:pedido_renglones(descripcion, unidad, cantidad, precio_unitario, orden, activo)",
    )
    .in("id", ids);
  if (error) throw new Error(`No se pudo leer los pedidos: ${error.message}`);
  type Fila = Omit<PedidoParaFacturar, "renglones"> & {
    renglones: (PedidoParaFacturar["renglones"][number] & { orden: number; activo: boolean })[];
  };
  const porId = new Map(((data ?? []) as unknown as Fila[]).map((p) => [p.id, p]));
  return ids.flatMap((id) => {
    const p = porId.get(id);
    if (!p) return [];
    return [
      {
        ...p,
        total: Number(p.total),
        envio: Number(p.envio),
        renglones: p.renglones
          .filter((r) => r.activo !== false)
          .sort((a, b) => a.orden - b.orden)
          .map((r) => ({
            descripcion: r.descripcion,
            unidad: r.unidad,
            cantidad: Number(r.cantidad),
            precio_unitario: Number(r.precio_unitario),
          })),
      },
    ];
  });
}

/** Clientes con RUC, para facturar sin pedido (factura sin detalle). */
export async function clientesConRuc() {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("clientes")
    .select("id, nombre, documento, razon_social")
    .eq("activo", true)
    .not("documento", "is", null)
    .order("nombre")
    .limit(500);
  return (data ?? []) as {
    id: string;
    nombre: string;
    documento: string;
    razon_social: string | null;
  }[];
}

/** CDC de las facturas guardadas en los últimos días (para no tomar dos veces la misma). */
export async function cdcsRecientes(): Promise<string[]> {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("facturas")
    .select("cdc")
    .not("cdc", "is", null)
    .order("creado_en", { ascending: false })
    .limit(200);
  return (data ?? []).map((f) => f.cdc as string);
}
