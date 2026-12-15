import type { Metadata } from "next";
import { horaEnParaguay, hoyEnParaguay } from "@/lib/fechas";
import { permisosActuales } from "@/lib/sesion";
import { obtenerAjustes } from "@/modules/ajustes/queries";
import { minutosParaCorte, proximaFechaReparto } from "@/modules/proveedores/rules";
import { datosInicio } from "@/modules/inicio/queries";
import { clientesParaEscribir, sumarDias } from "@/modules/inicio/rules";
import { empresasFijasDelDia } from "@/modules/pedidos/queries";
import { datosDelDia } from "@/modules/hoy/queries";
import { diaElegido } from "@/modules/hoy/rules";
import { VistaHoy, type AvisosDelDia } from "@/modules/hoy/components/VistaHoy";

export const metadata: Metadata = { title: "Hoy" };

/**
 * Hoy: el día de trabajo, como en el CRM. Se cambia de día con las flechas (?dia=AAAA-MM-DD).
 * Los números del mes, la ganancia y lo más vendido están en Resumen.
 */
export default async function Hoy({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const hoy = hoyEnParaguay();
  const fecha = diaElegido((await searchParams).dia, hoy);
  const esHoy = fecha === hoy;
  const permisos = await permisosActuales();
  const verCobros = permisos.has("cobros.ver");

  const [dia, ajustes, inicio] = await Promise.all([
    datosDelDia(fecha, hoy, verCobros),
    obtenerAjustes(),
    esHoy ? datosInicio(hoy, hoy, hoy, sumarDias(hoy, 1)) : null,
  ]);

  let avisos: AvisosDelDia = { corte: null, fijosSinCrear: null, sinCerrar: [], atrasados: [] };
  if (esHoy) {
    const proximoReparto = proximaFechaReparto(
      hoy,
      "00:00",
      ajustes.hora_corte,
      ajustes.dias_reparto,
    );
    const faltan = minutosParaCorte(horaEnParaguay(), ajustes.hora_corte);
    const fijos = permisos.has("pedidos.crear")
      ? (await empresasFijasDelDia(proximoReparto).catch(() => [])).filter((e) => !e.pedido)
      : [];
    avisos = {
      corte: permisos.has("proveedores.ver")
        ? {
            fecha: proximoReparto,
            texto: `Corte a las ${ajustes.hora_corte}${
              faltan > 0
                ? ` · faltan ${Math.floor(faltan / 60)} h ${faltan % 60} min`
                : " · ya pasó el corte"
            }`,
            urgente: faltan > 0 && faltan <= 120,
          }
        : null,
      fijosSinCrear:
        fijos.length > 0 ? { fecha: proximoReparto, nombres: fijos.map((e) => e.nombre) } : null,
      sinCerrar: inicio?.sinCerrar ?? [],
      atrasados: dia.atrasados,
    };
  }

  return (
    <VistaHoy
      fecha={fecha}
      hoy={hoy}
      pedidos={dia.pedidos}
      lesToca={dia.lesToca}
      avisos={avisos}
      escribir={inicio ? clientesParaEscribir(inicio.actividad, hoy, undefined, 6) : []}
      permisos={{
        crear: permisos.has("pedidos.crear"),
        entregar: permisos.has("pedidos.entregar"),
        confirmar: permisos.has("pedidos.editar"),
        cobrar: permisos.has("cobros.registrar"),
        verCobros,
      }}
    />
  );
}
