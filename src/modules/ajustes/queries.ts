import "server-only";
import { cache } from "react";
import { clienteSupabase } from "@/lib/supabase/servidor";

export type Ajustes = {
  margen_porcentaje: number;
  redondeo: number;
  hora_corte: string; // "20:00"
  datos_transferencia: string | null;
  dias_reparto: number[];
};

export const REDONDEOS = [1, 50, 100, 500, 1000] as const;

/** Ajustes del negocio (una sola fila). Si no se pueden leer, valores neutros. */
export const obtenerAjustes = cache(async (): Promise<Ajustes> => {
  const supabase = await clienteSupabase();
  const { data } = await supabase
    .from("ajustes")
    .select("margen_porcentaje, redondeo, hora_corte, datos_transferencia, dias_reparto")
    .maybeSingle();
  return {
    margen_porcentaje: Number(data?.margen_porcentaje ?? 0),
    redondeo: Number(data?.redondeo ?? 1),
    hora_corte: String(data?.hora_corte ?? "20:00").slice(0, 5),
    datos_transferencia: (data?.datos_transferencia as string | null) ?? null,
    dias_reparto: ((data?.dias_reparto as number[] | null) ?? [1, 2, 3, 5]).map(Number),
  };
});
