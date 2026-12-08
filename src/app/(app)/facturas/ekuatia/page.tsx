import type { Metadata } from "next";
import { permisosActuales } from "@/lib/sesion";
import { hoyEnParaguay } from "@/lib/fechas";
import { GOOGLE_CLIENT_ID } from "@/lib/config-publica";
import { cdcsRecientes, clientesConRuc, pedidosParaFacturar } from "@/modules/facturas/queries";
import { itemsFactura, separarRuc } from "@/modules/facturas/rules";
import { PuenteEkuatia, type OpcionFactura } from "@/modules/facturas/components/PuenteEkuatia";

export const metadata: Metadata = { title: "Facturar en e-Kuatia'i" };

type Props = { searchParams: Promise<{ modo?: string }> };

/** Ventanita que abre el marcador "LCF Facturar" desde e-Kuatia'i. */
export default async function PaginaPuenteEkuatia({ searchParams }: Props) {
  const { modo } = await searchParams;
  const permisos = await permisosActuales();
  if (!permisos.has("facturas.registrar")) {
    return <p className="text-sm text-stone-600">No tenés permiso para guardar facturas.</p>;
  }
  const [pedidos, clientes, cdcs] = await Promise.all([
    pedidosParaFacturar(),
    clientesConRuc(),
    cdcsRecientes(),
  ]);
  const opciones: OpcionFactura[] = pedidos.map((p) => {
    const ruc = separarRuc(p.cliente.documento);
    return {
      pedido_id: p.id,
      cliente_id: p.cliente.id,
      nombre: p.cliente.razon_social ?? p.cliente.nombre,
      titulo: `${p.cliente.nombre} · pedido ${p.numero}`,
      fecha: p.fecha_entrega,
      total: p.total,
      ruc,
      requiere_factura: p.cliente.requiere_factura,
      detallada: itemsFactura(p, true),
      sinDetalle: itemsFactura(p, false),
    };
  });
  return (
    <PuenteEkuatia
      modo={modo === "guardar" ? "guardar" : "llenar"}
      opciones={opciones}
      clientes={clientes.flatMap((c) => {
        const ruc = separarRuc(c.documento);
        return ruc ? [{ id: c.id, nombre: c.razon_social ?? c.nombre, alias: c.nombre, ruc }] : [];
      })}
      hoy={hoyEnParaguay()}
      cdcsGuardados={cdcs}
      googleClientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID}
    />
  );
}
