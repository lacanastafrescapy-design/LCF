import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import type { TipoCliente } from "./rules";

export type Cliente = {
  id: string;
  numero: string;
  nombre: string;
  tipo: TipoCliente;
  telefono: string | null;
  documento: string | null;
  razon_social: string | null;
  requiere_factura: boolean;
  direccion: string | null;
  zona: string | null;
  ubicacion_url: string | null;
  notas: string | null;
  dias_pedido: number[];
  presupuesto_fijo: number | null;
  entregas_por_ciclo: number | null;
  activo: boolean;
  motivo_baja: string | null;
  dado_de_baja_en: string | null;
  creado_en: string;
};

const COLUMNAS =
  "id, numero, nombre, tipo, telefono, documento, razon_social, requiere_factura, direccion, zona, ubicacion_url, notas, dias_pedido, presupuesto_fijo, entregas_por_ciclo, activo, motivo_baja, dado_de_baja_en, creado_en";

/** Lista de clientes, con búsqueda por nombre, número, teléfono, documento o zona. */
export async function listarClientes(opciones: { buscar?: string; inactivos?: boolean } = {}) {
  const supabase = await clienteSupabase();
  let consulta = supabase
    .from("clientes")
    .select(COLUMNAS)
    .eq("activo", !opciones.inactivos)
    .order("nombre")
    .limit(200);

  const texto = opciones.buscar
    ?.trim()
    .replace(/[%,()*]/g, " ")
    .trim();
  if (texto) {
    const digitos = texto.replace(/\D/g, "");
    const filtros = [
      `nombre.ilike.%${texto}%`,
      `numero.ilike.%${texto}%`,
      `zona.ilike.%${texto}%`,
      `razon_social.ilike.%${texto}%`,
    ];
    if (digitos.length >= 3) {
      filtros.push(`telefono.ilike.%${digitos.replace(/^0/, "")}%`, `documento.ilike.%${digitos}%`);
    }
    consulta = consulta.or(filtros.join(","));
  }

  const { data, error } = await consulta;
  if (error) throw new Error(`No se pudo leer la lista de clientes: ${error.message}`);
  return (data ?? []) as Cliente[];
}

export async function obtenerCliente(id: string): Promise<Cliente | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("clientes")
    .select(COLUMNAS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el cliente: ${error.message}`);
  return data as Cliente | null;
}

/** Otros clientes con el mismo celular: para avisar posibles duplicados. */
export async function clientesConTelefono(telefono: string, excepto?: string) {
  const supabase = await clienteSupabase();
  let consulta = supabase.from("clientes").select("id, numero, nombre").eq("telefono", telefono);
  if (excepto) consulta = consulta.neq("id", excepto);
  const { data } = await consulta.limit(5);
  return data ?? [];
}
