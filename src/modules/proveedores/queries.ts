import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import type { RenglonParaProveedor } from "./rules";

export type Proveedor = {
  id: string;
  numero: string;
  nombre: string;
  telefono: string | null;
  notas: string | null;
  activo: boolean;
};

export async function listarProveedores(): Promise<Proveedor[]> {
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("proveedores")
    .select("id, numero, nombre, telefono, notas, activo")
    .order("activo", { ascending: false })
    .order("nombre");
  if (error) throw new Error(`No se pudo leer los proveedores: ${error.message}`);
  return (data ?? []) as Proveedor[];
}

type FilaRenglon = {
  descripcion: string;
  unidad: string;
  cantidad: number | string;
  activo: boolean;
  pedido: { numero: string; cliente: { nombre: string } };
};

function aRenglones(filas: FilaRenglon[]): RenglonParaProveedor[] {
  return filas
    .filter((r) => r.activo)
    .map((r) => ({
      cliente: r.pedido.cliente.nombre,
      descripcion: r.descripcion,
      unidad: r.unidad,
      cantidad: Number(r.cantidad),
    }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, "es"));
}

/** Renglones de los pedidos de una fecha que todavía no se mandaron al proveedor. */
export async function pendientesDeEnviar(fecha: string) {
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("pedido_renglones")
    .select(
      "descripcion, unidad, cantidad, activo, pedido:pedidos!inner(numero, fecha_entrega, estado, pedido_proveedor_id, cliente:clientes!cliente_id(nombre))",
    )
    .eq("pedido.fecha_entrega", fecha)
    .in("pedido.estado", ["tomado", "confirmado"])
    .is("pedido.pedido_proveedor_id", null)
    .limit(5000);
  if (error) throw new Error(`No se pudo leer los pedidos: ${error.message}`);
  const renglones = aRenglones((data ?? []) as unknown as FilaRenglon[]);
  const pedidos = new Set(((data ?? []) as unknown as FilaRenglon[]).map((r) => r.pedido.numero))
    .size;
  return { renglones, pedidos };
}

/** Pedidos a proveedores ya enviados, más recientes primero. */
export async function listarPedidosProveedor(limite = 20) {
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("pedidos_proveedor")
    .select(
      "id, numero, fecha_entrega, estado, creado_en, proveedor:proveedores!proveedor_id(nombre)",
    )
    .order("creado_en", { ascending: false })
    .limit(limite);
  if (error) throw new Error(`No se pudo leer los pedidos a proveedores: ${error.message}`);
  return (data ?? []) as unknown as {
    id: string;
    numero: string;
    fecha_entrega: string;
    estado: string;
    creado_en: string;
    proveedor: { nombre: string };
  }[];
}

export async function obtenerPedidoProveedor(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("pedidos_proveedor")
    .select(
      "id, numero, fecha_entrega, estado, creado_en, proveedor:proveedores!proveedor_id(nombre, telefono)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el pedido: ${error.message}`);
  if (!data) return null;
  const { data: filas, error: e2 } = await supabase
    .from("pedido_renglones")
    .select(
      "descripcion, unidad, cantidad, activo, pedido:pedidos!inner(numero, estado, pedido_proveedor_id, cliente:clientes!cliente_id(nombre))",
    )
    .eq("pedido.pedido_proveedor_id", id)
    .neq("pedido.estado", "anulado")
    .limit(5000);
  if (e2) throw new Error(`No se pudo leer los renglones: ${e2.message}`);
  return {
    ...(data as unknown as {
      id: string;
      numero: string;
      fecha_entrega: string;
      estado: string;
      creado_en: string;
      proveedor: { nombre: string; telefono: string | null };
    }),
    renglones: aRenglones((filas ?? []) as unknown as FilaRenglon[]),
  };
}
