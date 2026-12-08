"use client";

import { useEffect, useRef, useState } from "react";
import { formatearGs } from "@/lib/dinero";
import { formatearFecha } from "@/lib/fechas";
import { guardarFacturaEmitida, marcarFacturaEnDrive } from "../actions";
import { ORIGEN_EKUATIA } from "../ekuatia/origen";
import { subirPdfADrive } from "../drive";
import { CONCEPTO_SIN_DETALLE, totalItems, type ItemEkuatia } from "../rules";

export type OpcionFactura = {
  pedido_id: string;
  cliente_id: string;
  nombre: string;
  titulo: string;
  fecha: string;
  total: number;
  ruc: { ruc: string; dv: string } | null;
  requiere_factura: boolean;
  detallada: ItemEkuatia[];
  sinDetalle: ItemEkuatia[];
};

type ClienteRuc = { id: string; nombre: string; alias: string; ruc: { ruc: string; dv: string } };

/** Lo que viaja a e-Kuatia'i para llenar el formulario (y vuelve con la factura emitida). */
type DatosFactura = {
  pedido_id: string | null;
  cliente_id: string;
  nombre: string;
  ruc: string;
  dv: string;
  total: number;
  items: ItemEkuatia[];
};

type Emitida = DatosFactura & { receptor: string; numero: string; cdc: string; fecha: string };

type Props = {
  modo: "llenar" | "guardar";
  opciones: OpcionFactura[];
  clientes: ClienteRuc[];
  hoy: string;
  googleClientId: string;
  /** CDC de facturas ya guardadas hace poco: el marcador no las vuelve a tomar. */
  cdcsGuardados: string[];
};

function avisarAlMarcador(mensaje: Record<string, unknown>) {
  window.opener?.postMessage({ ...mensaje }, ORIGEN_EKUATIA);
}

export function PuenteEkuatia(props: Props) {
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">
        {props.modo === "llenar" ? "¿Qué factura hacemos?" : "Guardar factura emitida"}
      </h1>
      {props.modo === "llenar" ? (
        <Elegir {...props} />
      ) : (
        <Guardar googleClientId={props.googleClientId} cdcs={props.cdcsGuardados} />
      )}
    </div>
  );
}

function Elegir({ opciones, clientes, hoy }: Props) {
  const [enviado, setEnviado] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<Record<string, boolean>>({});
  const [clienteId, setClienteId] = useState("");
  const [monto, setMonto] = useState("");

  function enviar(datos: DatosFactura) {
    avisarAlMarcador({ lcf: "llenar", factura: datos });
    setEnviado(datos.nombre);
    setTimeout(() => window.close(), 1500);
  }

  if (enviado) {
    return (
      <p className="rounded-lg bg-marca-50 px-3 py-2 text-marca-800">
        Listo. Volvé a e-Kuatia&apos;i: se está llenando la factura de {enviado}.
      </p>
    );
  }

  const cliente = clientes.find((c) => c.id === clienteId);
  const montoNumero = Number(monto.replace(/\D/g, ""));

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-sm font-medium text-stone-600">Pedidos cerrados sin factura</h2>
        {opciones.length === 0 ? (
          <p className="text-sm text-stone-500">No hay pedidos cerrados sin factura.</p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {opciones.map((o) => {
              const conDetalle = detalle[o.pedido_id] ?? o.detallada.length > 1;
              const items = conDetalle ? o.detallada : o.sinDetalle;
              const suma = totalItems(items);
              return (
                <li key={o.pedido_id} className="space-y-2 px-4 py-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span>
                      <span className="font-medium">{o.titulo}</span>
                      <span className="block text-stone-500">
                        Entrega {formatearFecha(o.fecha)} · {formatearGs(o.total)}
                      </span>
                    </span>
                    {o.requiere_factura ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                        quiere factura
                      </span>
                    ) : null}
                  </div>
                  {o.ruc ? (
                    <>
                      <label className="flex items-center gap-2 text-stone-700">
                        <input
                          type="checkbox"
                          checked={!conDetalle}
                          onChange={(e) =>
                            setDetalle((d) => ({ ...d, [o.pedido_id]: !e.target.checked }))
                          }
                        />
                        Sin detalle (&quot;{CONCEPTO_SIN_DETALLE}&quot;, todo al 5 %)
                      </label>
                      {suma !== o.total ? (
                        <p className="text-amber-800">
                          Los renglones suman {formatearGs(suma)}; revisá en e-Kuatia&apos;i.
                        </p>
                      ) : null}
                      <button
                        type="button"
                        onClick={() =>
                          enviar({
                            pedido_id: o.pedido_id,
                            cliente_id: o.cliente_id,
                            nombre: o.nombre,
                            ruc: o.ruc!.ruc,
                            dv: o.ruc!.dv,
                            total: o.total,
                            items,
                          })
                        }
                        className="w-full rounded-lg bg-marca-700 px-3 py-2 font-medium text-white hover:bg-marca-800"
                      >
                        Llenar factura · {formatearGs(o.total)}
                      </button>
                    </>
                  ) : (
                    <p className="text-red-700">
                      Este cliente no tiene RUC cargado. Agregalo en su ficha para facturar.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-2 rounded-xl bg-white p-4 text-sm ring-1 ring-stone-200">
        <h2 className="font-medium">Factura sin pedido</h2>
        <p className="text-stone-500">
          Una sola línea &quot;{CONCEPTO_SIN_DETALLE}&quot; al 5 %, con fecha de hoy (
          {formatearFecha(hoy)}).
        </p>
        <select
          value={clienteId}
          onChange={(e) => setClienteId(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-3 py-2"
        >
          <option value="">Elegí el cliente…</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.alias} · {c.ruc.ruc}-{c.ruc.dv}
            </option>
          ))}
        </select>
        <input
          inputMode="numeric"
          placeholder="Total, ej. 230.500"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-3 py-2"
        />
        <button
          type="button"
          disabled={!cliente || !(montoNumero > 0)}
          onClick={() =>
            cliente &&
            enviar({
              pedido_id: null,
              cliente_id: cliente.id,
              nombre: cliente.nombre,
              ruc: cliente.ruc.ruc,
              dv: cliente.ruc.dv,
              total: montoNumero,
              items: [
                { descripcion: CONCEPTO_SIN_DETALLE, cantidad: 1, precio: montoNumero, iva: 5 },
              ],
            })
          }
          className="w-full rounded-lg bg-marca-700 px-3 py-2 font-medium text-white hover:bg-marca-800 disabled:opacity-40"
        >
          Llenar factura
        </button>
      </section>
    </div>
  );
}

type Estado =
  | { paso: "esperando" }
  | { paso: "lista"; factura: Emitida; pdf: Blob }
  | { paso: "guardando"; factura: Emitida; texto: string }
  | { paso: "hecho"; nombre: string; enlace: string | null; aviso?: string }
  | { paso: "error"; factura: Emitida; pdf: Blob; error: string };

function Guardar({ googleClientId, cdcs }: { googleClientId: string; cdcs: string[] }) {
  const [estado, setEstado] = useState<Estado>({ paso: "esperando" });
  const recibido = useRef(false);

  useEffect(() => {
    function alRecibir(e: MessageEvent) {
      if (e.origin !== ORIGEN_EKUATIA || e.source !== window.opener) return;
      const d = e.data as { lcf?: string; factura?: Emitida; pdf?: Blob };
      if (d?.lcf !== "emitida" || !d.factura || !(d.pdf instanceof Blob)) return;
      recibido.current = true;
      setEstado({ paso: "lista", factura: d.factura, pdf: d.pdf });
    }
    window.addEventListener("message", alRecibir);
    const t = setInterval(() => {
      if (!recibido.current) avisarAlMarcador({ lcf: "hola", cdcs });
    }, 400);
    return () => {
      window.removeEventListener("message", alRecibir);
      clearInterval(t);
    };
  }, [cdcs]);

  async function guardar(factura: Emitida, pdf: Blob) {
    setEstado({ paso: "guardando", factura, texto: "Guardando en la app…" });
    const datos = new FormData();
    datos.set("numero", factura.numero);
    datos.set("cdc", factura.cdc);
    datos.set("cliente_id", factura.cliente_id);
    datos.set("pedido_id", factura.pedido_id ?? "");
    datos.set("fecha", factura.fecha);
    datos.set("monto", String(factura.total));
    datos.set("receptor", factura.receptor);
    datos.set("pdf", new File([pdf], "factura.pdf", { type: "application/pdf" }));
    const r = await guardarFacturaEmitida(datos);
    if (!r.ok) {
      setEstado({ paso: "error", factura, pdf, error: r.error });
      avisarAlMarcador({ lcf: "guardada", ok: false, error: r.error });
      return;
    }
    if (r.yaEstaba && r.driveId) {
      setEstado({
        paso: "hecho",
        nombre: r.nombre,
        enlace: `https://drive.google.com/file/d/${r.driveId}/view`,
        aviso: "Esta factura ya estaba guardada en Drive; no se subió de nuevo.",
      });
      avisarAlMarcador({ lcf: "guardada", ok: true, nombre: r.nombre });
      return;
    }
    if (!googleClientId) {
      setEstado({
        paso: "hecho",
        nombre: r.nombre,
        enlace: `/facturas/${r.id}`,
        aviso: "Quedó guardada en la app. Falta conectar Google Drive para que se suba sola.",
      });
      avisarAlMarcador({ lcf: "guardada", ok: true, nombre: r.nombre });
      return;
    }
    setEstado({ paso: "guardando", factura, texto: "Subiendo a Google Drive…" });
    try {
      const archivo = await subirPdfADrive(googleClientId, pdf, r.nombre);
      const m = await marcarFacturaEnDrive(r.id, archivo.id);
      if (m.error) throw new Error(m.error);
      setEstado({ paso: "hecho", nombre: r.nombre, enlace: archivo.enlace });
      avisarAlMarcador({ lcf: "guardada", ok: true, nombre: r.nombre });
    } catch (e) {
      const error = e instanceof Error ? e.message : "No se pudo subir a Drive.";
      setEstado({
        paso: "error",
        factura,
        pdf,
        error: `Quedó en la app, pero Drive falló: ${error}`,
      });
      avisarAlMarcador({ lcf: "guardada", ok: false, error });
    }
  }

  if (estado.paso === "esperando") {
    return <p className="text-sm text-stone-600">Esperando la factura de e-Kuatia&apos;i…</p>;
  }
  if (estado.paso === "hecho") {
    return (
      <div className="space-y-2 rounded-lg bg-marca-50 px-3 py-3 text-marca-800">
        <p>
          Guardada como <strong>{estado.nombre}</strong>.
        </p>
        {estado.aviso ? <p className="text-sm text-amber-800">{estado.aviso}</p> : null}
        {estado.enlace ? (
          <a href={estado.enlace} target="_blank" rel="noopener noreferrer" className="underline">
            Ver la factura
          </a>
        ) : null}
      </div>
    );
  }
  const f = estado.factura;
  return (
    <div className="space-y-3 rounded-xl bg-white p-4 text-sm ring-1 ring-stone-200">
      <p>
        <span className="block font-medium">{f.receptor}</span>
        Factura {f.numero} · {formatearFecha(f.fecha)} · {formatearGs(f.total)}
      </p>
      {estado.paso === "guardando" ? (
        <p className="text-stone-600">{estado.texto}</p>
      ) : (
        <>
          {estado.paso === "error" ? <p className="text-red-700">{estado.error}</p> : null}
          <button
            type="button"
            onClick={() => guardar(f, estado.pdf)}
            className="w-full rounded-lg bg-marca-700 px-3 py-2 font-medium text-white hover:bg-marca-800"
          >
            {estado.paso === "error" ? "Probar de nuevo" : "Guardar en Drive"}
          </button>
        </>
      )}
    </div>
  );
}
