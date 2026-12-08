import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import type { EstadoPedido } from "./rules";
import { empresasDelDia } from "./fijos";

export type RenglonPedido = {
  id: string;
  producto_id: string;
  descripcion: string;
  unidad: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  costo_unitario: number | null;
  costo_subtotal: number | null;
  orden: number;
};

export type PedidoLista = {
  id: string;
  numero: string;
  fecha: string;
  fecha_entrega: string;
  estado: EstadoPedido;
  total: number;
  cerrado_en: string | null;
  cliente: {
    id: string;
    nombre: string;
    zona: string | null;
    telefono: string | null;
    tipo: string;
  };
};

export type Pedido = PedidoLista & {
  envio: number;
  subtotal: number;
  notas: string | null;
  motivo_anulacion: string | null;
  motivo_reapertura: string | null;
  costo: number;
  costo_completo: boolean;
  creado_en: string;
  renglones: RenglonPedido[];
};

const COLUMNAS_LISTA =
  "id, numero, fecha, fecha_entrega, estado, total, cerrado_en, cliente:clientes!cliente_id(id, nombre, zona, telefono, tipo)";

function aNumeros<T extends Record<string, unknown>>(fila: T, campos: (keyof T)[]): T {
  const copia = { ...fila };
  for (const c of campos) if (copia[c] !== null) copia[c] = Number(copia[c]) as T[keyof T];
  return copia;
}

/** Pedidos con entrega entre dos fechas (inclusive), sin anulados salvo que se pidan. */
export async function listarPedidos(opciones: {
  entregaDesde?: string;
  entregaHasta?: string;
  estados?: EstadoPedido[];
  clienteId?: string;
  limite?: number;
  orden?: "entrega" | "recientes";
}): Promise<PedidoLista[]> {
  const supabase = await clienteSupabase();
  let consulta = supabase.from("pedidos").select(COLUMNAS_LISTA);
  if (opciones.entregaDesde) consulta = consulta.gte("fecha_entrega", opciones.entregaDesde);
  if (opciones.entregaHasta) consulta = consulta.lte("fecha_entrega", opciones.entregaHasta);
  if (opciones.estados) consulta = consulta.in("estado", opciones.estados);
  if (opciones.clienteId) consulta = consulta.eq("cliente_id", opciones.clienteId);
  consulta =
    opciones.orden === "recientes"
      ? consulta.order("creado_en", { ascending: false })
      : consulta.order("fecha_entrega").order("numero");
  const { data, error } = await consulta.limit(opciones.limite ?? 100);
  if (error) throw new Error(`No se pudo leer los pedidos: ${error.message}`);
  return ((data ?? []) as unknown as PedidoLista[]).map((p) => aNumeros(p, ["total"]));
}

const COLUMNAS_COMPLETAS = `${COLUMNAS_LISTA}, envio, subtotal, notas, motivo_anulacion,
  motivo_reapertura, costo, costo_completo, creado_en,
  renglones:pedido_renglones(id, producto_id, descripcion, unidad, cantidad, precio_unitario,
    subtotal, costo_unitario, costo_subtotal, orden, activo)`;

function normalizarPedido(data: unknown): Pedido {
  const p = data as Omit<Pedido, "renglones"> & {
    renglones: (RenglonPedido & { activo: boolean })[];
  };
  return {
    ...aNumeros(p, ["total", "envio", "subtotal", "costo"]),
    renglones: p.renglones
      .filter((r) => r.activo)
      .sort((a, b) => a.orden - b.orden)
      .map((r) =>
        aNumeros(r, [
          "cantidad",
          "precio_unitario",
          "subtotal",
          "costo_unitario",
          "costo_subtotal",
        ]),
      ),
  };
}

export async function obtenerPedido(id: string): Promise<Pedido | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("pedidos")
    .select(COLUMNAS_COMPLETAS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el pedido: ${error.message}`);
  return data ? normalizarPedido(data) : null;
}

/** Pedidos de una fecha de entrega con sus renglones, sin anulados, en orden de carga. */
export async function pedidosDelDia(fecha: string): Promise<Pedido[]> {
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("pedidos")
    .select(COLUMNAS_COMPLETAS)
    .eq("fecha_entrega", fecha)
    .neq("estado", "anulado")
    .order("numero")
    .limit(300);
  if (error) throw new Error(`No se pudo leer los pedidos del día: ${error.message}`);
  return (data ?? []).map(normalizarPedido);
}

/** Datos para el formulario: clientes activos y productos activos. */
export async function opcionesFormulario() {
  const supabase = await clienteSupabase();
  const [clientes, productos] = await Promise.all([
    supabase
      .from("clientes")
      .select("id, nombre, zona, tipo")
      .eq("activo", true)
      .order("nombre")
      .limit(2000),
    supabase
      .from("productos")
      .select("id, nombre, unidad, precio, categoria")
      .eq("activo", true)
      .order("nombre")
      .limit(1000),
  ]);
  return {
    clientes: (clientes.data ?? []) as {
      id: string;
      nombre: string;
      zona: string | null;
      tipo?: string;
    }[],
    productos: (
      (productos.data ?? []) as { id: string; nombre: string; unidad: string; precio: number }[]
    ).map((p) => ({ ...p, precio: Number(p.precio) })),
  };
}

/** Empresas con presupuesto fijo que reciben en esa fecha, y si ya tienen pedido ese día. */
export async function empresasFijasDelDia(fecha: string) {
  const supabase = await clienteSupabase();
  const [clientes, pedidos] = await Promise.all([
    supabase
      .from("clientes")
      .select("id, nombre, presupuesto_fijo, dias_pedido, activo")
      .not("presupuesto_fijo", "is", null)
      .eq("activo", true)
      .limit(300),
    supabase
      .from("pedidos")
      .select("id, numero, cliente_id, total")
      .eq("fecha_entrega", fecha)
      .neq("estado", "anulado")
      .limit(500),
  ]);
  if (clientes.error) throw new Error(`No se pudo leer las empresas: ${clientes.error.message}`);
  if (pedidos.error) throw new Error(`No se pudo leer los pedidos: ${pedidos.error.message}`);
  const porCliente = new Map(
    (pedidos.data ?? []).map((p) => [
      p.cliente_id as string,
      { id: p.id as string, numero: p.numero as string, total: Number(p.total) },
    ]),
  );
  return empresasDelDia(
    (clientes.data ?? []).map((c) => ({
      id: c.id as string,
      nombre: c.nombre as string,
      presupuesto_fijo: c.presupuesto_fijo === null ? null : Number(c.presupuesto_fijo),
      dias_pedido: ((c.dias_pedido as number[] | null) ?? []).map(Number),
      activo: Boolean(c.activo),
    })),
    fecha,
  ).map((c) => ({ ...c, pedido: porCliente.get(c.id) ?? null }));
}
