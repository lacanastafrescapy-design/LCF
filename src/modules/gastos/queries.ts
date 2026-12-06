import "server-only";
import { clienteSupabase } from "@/lib/supabase/servidor";
import type { Medio } from "@/modules/cobros/rules";
import type { Categoria } from "./rules";

export type Egreso = {
  id: string;
  numero: string;
  fecha: string;
  categoria: Categoria;
  monto: number;
  medio: Medio;
  descripcion: string | null;
  comprobante: string | null;
  estado: "vigente" | "anulado";
  motivo_anulacion: string | null;
  proveedor: { id: string; nombre: string } | null;
};

const COLUMNAS =
  "id, numero, fecha, categoria, monto, medio, descripcion, comprobante, estado, motivo_anulacion, proveedor:proveedores!proveedor_id(id, nombre)";

export async function listarEgresos(opciones: { desde?: string; limite?: number } = {}) {
  const supabase = await clienteSupabase();
  let consulta = supabase.from("egresos").select(COLUMNAS);
  if (opciones.desde) consulta = consulta.gte("fecha", opciones.desde);
  const { data, error } = await consulta
    .order("fecha", { ascending: false })
    .order("numero", { ascending: false })
    .limit(opciones.limite ?? 500);
  if (error) throw new Error(`No se pudo leer los gastos: ${error.message}`);
  return ((data ?? []) as unknown as Egreso[]).map((e) => ({ ...e, monto: Number(e.monto) }));
}

export async function obtenerEgreso(id: string): Promise<Egreso | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await clienteSupabase();
  const { data } = await supabase.from("egresos").select(COLUMNAS).eq("id", id).maybeSingle();
  return data
    ? { ...(data as unknown as Egreso), monto: Number((data as { monto: unknown }).monto) }
    : null;
}

/** Costo de los pedidos con precios cerrados y lo pagado a proveedores, desde el inicio. */
export async function cuentaProveedores() {
  const supabase = await clienteSupabase();
  const [costos, pagos] = await Promise.all([
    supabase
      .from("pedidos")
      .select("costo")
      .not("cerrado_en", "is", null)
      .neq("estado", "anulado")
      .limit(20000),
    supabase
      .from("egresos")
      .select("monto")
      .eq("categoria", "proveedor")
      .eq("estado", "vigente")
      .limit(20000),
  ]);
  const suma = (filas: { [k: string]: unknown }[] | null, campo: string) =>
    (filas ?? []).reduce((t, f) => t + Number(f[campo] ?? 0), 0);
  return { costo: suma(costos.data, "costo"), pagado: suma(pagos.data, "monto") };
}

export async function proveedoresActivos() {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("proveedores")
    .select("id, nombre")
    .eq("activo", true)
    .order("nombre");
  return (data ?? []) as { id: string; nombre: string }[];
}

export async function enlaceDocumento(ruta: string): Promise<string | null> {
  const supabase = await clienteSupabase();
  const { data } = await supabase.storage.from("documentos").createSignedUrl(ruta, 300);
  return data?.signedUrl ?? null;
}
