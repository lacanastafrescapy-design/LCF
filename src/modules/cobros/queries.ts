import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import type { Medio } from "./rules";

export type SaldoCliente = {
  cliente_id: string;
  numero: string;
  nombre: string;
  tipo: string;
  telefono: string | null;
  entregas_por_ciclo: number | null;
  vendido: number;
  cobrado: number;
  saldo: number;
  pedidos_pendientes: number;
  pendiente_desde: string | null;
  ultimo_cobro: string | null;
};

export type Cobro = {
  id: string;
  numero: string;
  fecha: string;
  monto: number;
  medio: Medio;
  referencia: string | null;
  comprobante: string | null;
  notas: string | null;
  estado: "vigente" | "anulado";
  motivo_anulacion: string | null;
  anulado_en: string | null;
  creado_en: string;
  cliente: { id: string; nombre: string; telefono: string | null };
};

export type CobranzaPedido = {
  pedido_id: string;
  numero: string;
  fecha_entrega: string;
  total: number;
  cubierto: number;
  pendiente: number;
};

const numerico = <T extends Record<string, unknown>>(fila: T, campos: (keyof T)[]): T => {
  const copia = { ...fila };
  for (const c of campos) if (copia[c] !== null) copia[c] = Number(copia[c]) as T[keyof T];
  return copia;
};

const COLUMNAS_COBRO =
  "id, numero, fecha, monto, medio, referencia, comprobante, notas, estado, motivo_anulacion, anulado_en, creado_en, cliente:clientes!cliente_id(id, nombre, telefono)";

export async function listarSaldos(): Promise<SaldoCliente[]> {
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("saldos_clientes")
    .select("*")
    .order("saldo", { ascending: false })
    .limit(2000);
  if (error) throw new Error(`No se pudo leer los saldos: ${error.message}`);
  return (data ?? []).map((f) =>
    numerico(f as SaldoCliente, ["vendido", "cobrado", "saldo", "pedidos_pendientes"]),
  );
}

export async function saldoDeCliente(clienteId: string): Promise<SaldoCliente | null> {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("saldos_clientes")
    .select("*")
    .eq("cliente_id", clienteId)
    .maybeSingle();
  return data
    ? numerico(data as SaldoCliente, ["vendido", "cobrado", "saldo", "pedidos_pendientes"])
    : null;
}

export async function pedidosPendientes(clienteId: string): Promise<CobranzaPedido[]> {
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("cobranza_pedidos")
    .select("pedido_id, numero, fecha_entrega, total, cubierto, pendiente")
    .eq("cliente_id", clienteId)
    .gt("pendiente", 0)
    .order("fecha_entrega")
    .order("numero");
  if (error) throw new Error(`No se pudo leer los pedidos pendientes: ${error.message}`);
  return (data ?? []).map((f) => numerico(f as CobranzaPedido, ["total", "cubierto", "pendiente"]));
}

export async function listarCobros(opciones: { clienteId?: string; limite?: number } = {}) {
  const supabase = await clienteSupabase();
  let consulta = supabase.from("cobros").select(COLUMNAS_COBRO);
  if (opciones.clienteId) consulta = consulta.eq("cliente_id", opciones.clienteId);
  const { data, error } = await consulta
    .order("fecha", { ascending: false })
    .order("numero", { ascending: false })
    .limit(opciones.limite ?? 30);
  if (error) throw new Error(`No se pudo leer los cobros: ${error.message}`);
  return ((data ?? []) as unknown as Cobro[]).map((c) => numerico(c, ["monto"]));
}

export async function obtenerCobro(id: string): Promise<Cobro | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("cobros")
    .select(COLUMNAS_COBRO)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el cobro: ${error.message}`);
  return data ? numerico(data as unknown as Cobro, ["monto"]) : null;
}

/** Enlace temporal (5 minutos) para ver el comprobante. */
export async function enlaceComprobante(ruta: string): Promise<string | null> {
  const supabase = await clienteSupabase();
  const { data } = await supabase.storage.from("comprobantes").createSignedUrl(ruta, 300);
  return data?.signedUrl ?? null;
}

/** Clientes activos para elegir en el formulario. */
export async function clientesParaCobro() {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("clientes")
    .select("id, nombre")
    .eq("activo", true)
    .order("nombre")
    .limit(2000);
  return (data ?? []) as { id: string; nombre: string }[];
}

/** Todos los pedidos con algo pendiente, agrupados por cliente. */
export async function pendientesPorCliente(): Promise<Map<string, CobranzaPedido[]>> {
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("cobranza_pedidos")
    .select("cliente_id, pedido_id, numero, fecha_entrega, total, cubierto, pendiente")
    .gt("pendiente", 0)
    .order("fecha_entrega")
    .order("numero")
    .limit(5000);
  if (error) throw new Error(`No se pudo leer los pendientes: ${error.message}`);
  const mapa = new Map<string, CobranzaPedido[]>();
  for (const f of data ?? []) {
    const fila = numerico(f as CobranzaPedido & { cliente_id: string }, [
      "total",
      "cubierto",
      "pendiente",
    ]);
    const lista = mapa.get(fila.cliente_id) ?? [];
    lista.push(fila);
    mapa.set(fila.cliente_id, lista);
  }
  return mapa;
}
