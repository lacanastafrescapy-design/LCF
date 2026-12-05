import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import type { Categoria, Unidad } from "./rules";

export type Producto = {
  id: string;
  numero: string;
  nombre: string;
  categoria: Categoria;
  unidad: Unidad;
  precio: number;
  notas: string | null;
  activo: boolean;
  motivo_baja: string | null;
};

export type CambioPrecio = {
  id: number;
  precio_anterior: number | null;
  precio_nuevo: number;
  cambiado_en: string;
  usuario: { nombre: string } | null;
};

const COLUMNAS = "id, numero, nombre, categoria, unidad, precio, notas, activo, motivo_baja";

// Los bigint llegan como número desde PostgREST; se asegura el tipo entero.
function normalizar(p: Producto): Producto {
  return { ...p, precio: Number(p.precio) };
}

export async function listarProductos(opciones: { buscar?: string; inactivos?: boolean } = {}) {
  const supabase = await clienteSupabase();
  let consulta = supabase
    .from("productos")
    .select(COLUMNAS)
    .eq("activo", !opciones.inactivos)
    .order("nombre")
    .limit(500);
  const texto = opciones.buscar
    ?.trim()
    .replace(/[%,()*]/g, " ")
    .trim();
  if (texto) consulta = consulta.or(`nombre.ilike.%${texto}%,numero.ilike.%${texto}%`);
  const { data, error } = await consulta;
  if (error) throw new Error(`No se pudo leer los productos: ${error.message}`);
  return ((data ?? []) as Producto[]).map(normalizar);
}

export async function obtenerProducto(id: string): Promise<Producto | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await clienteSupabase();
  const { data, error } = await supabase
    .from("productos")
    .select(COLUMNAS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el producto: ${error.message}`);
  return data ? normalizar(data as Producto) : null;
}

export async function historialPrecios(id: string): Promise<CambioPrecio[]> {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("precios_producto")
    .select("id, precio_anterior, precio_nuevo, cambiado_en, usuario:usuarios!cambiado_por(nombre)")
    .eq("producto_id", id)
    .order("cambiado_en", { ascending: false })
    .limit(30);
  return ((data ?? []) as unknown as CambioPrecio[]).map((c) => ({
    ...c,
    precio_anterior: c.precio_anterior === null ? null : Number(c.precio_anterior),
    precio_nuevo: Number(c.precio_nuevo),
  }));
}
