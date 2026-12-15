"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { formatearGs, interpretarGs } from "@/lib/dinero";
import { calcularTotales, interpretarCantidad, mostrarCantidad } from "../rules";
import {
  ayudaNuevoPedido,
  leerFotoPedido,
  type AyudaNuevoPedido,
  type EstadoFormulario,
} from "../actions";
import { achicarFoto } from "@/lib/fotos";
import { buscarCliente as clientePorNombre, leerPedido } from "../texto";
import { UNIDADES } from "@/modules/productos/rules";
import { formatearFecha } from "@/lib/fechas";

type ClienteOpcion = { id: string; nombre: string; zona: string | null; tipo?: string };
type ProductoOpcion = { id: string; nombre: string; unidad: string; precio: number };

type Linea = {
  clave: string;
  id?: string;
  producto_id: string;
  /** Producto que no está en el catálogo: se da de alta al guardar el pedido. */
  nuevo?: { clave: string };
  nombre: string;
  unidad: string;
  cantidad: string;
  precio: string;
};

export type PedidoInicial = {
  cliente: ClienteOpcion;
  fecha_entrega: string;
  envio: number;
  notas: string | null;
  renglones: {
    id: string;
    producto_id: string;
    descripcion: string;
    unidad: string;
    cantidad: number;
    precio_unitario: number;
  }[];
};

type Props = {
  accion: (estado: EstadoFormulario, datos: FormData) => Promise<EstadoFormulario>;
  clave?: string;
  clientes: ClienteOpcion[];
  productos: ProductoOpcion[];
  hoy: string;
  /** Próximo día de reparto según el corte. */
  fechaSugerida?: string;
  clienteInicial?: ClienteOpcion;
  pedido?: PedidoInicial;
  volver: string;
};

const estiloCampo =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base focus:border-marca-600 focus:ring-2 focus:ring-marca-100 focus:outline-none";

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function miles(n: number) {
  return formatearGs(n).replace("Gs. ", "");
}

export function FormularioPedido(props: Props) {
  const { accion, clave, clientes, productos, hoy, pedido, volver } = props;
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [cliente, setCliente] = useState<ClienteOpcion | null>(
    pedido?.cliente ?? props.clienteInicial ?? null,
  );
  const [buscarCliente, setBuscarCliente] = useState("");
  // Grupo Petra: sin costo de envío.
  const sinEnvio = cliente?.tipo === "petra";
  const [fecha, setFecha] = useState(pedido?.fecha_entrega ?? props.fechaSugerida ?? hoy);
  const [envio, setEnvio] = useState(pedido && pedido.envio > 0 ? miles(pedido.envio) : "");
  const [notas, setNotas] = useState(pedido?.notas ?? "");
  const [buscarProducto, setBuscarProducto] = useState("");
  const [lineas, setLineas] = useState<Linea[]>(
    (pedido?.renglones ?? []).map((r) => ({
      clave: r.id,
      id: r.id,
      producto_id: r.producto_id,
      nombre: r.descripcion,
      unidad: r.unidad,
      cantidad: mostrarCantidad(r.cantidad),
      precio: miles(r.precio_unitario),
    })),
  );

  // Repetir el último pedido y avisar si ya tiene uno ese día (solo al cargar uno nuevo).
  const [ayuda, setAyuda] = useState<(AyudaNuevoPedido & { para: string }) | null>(null);
  const [repetido, setRepetido] = useState<string | null>(null);
  useEffect(() => {
    if (pedido || !cliente) return;
    let vigente = true;
    const para = `${cliente.id}|${fecha}`;
    ayudaNuevoPedido(cliente.id, fecha)
      .then((r) => {
        if (vigente) setAyuda({ ...r, para });
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [pedido, cliente, fecha]);
  const ayudaActual = ayuda && cliente && ayuda.para === `${cliente.id}|${fecha}` ? ayuda : null;

  function repetirUltimo() {
    const ultimo = ayudaActual?.ultimo;
    if (!ultimo) return;
    const nuevas = [...lineas];
    let faltan = 0;
    for (const r of ultimo.renglones) {
      // Precio de hoy del catálogo; si el producto ya no está, no se puede repetir.
      const p = productos.find((x) => x.id === r.producto_id);
      if (!p) {
        faltan++;
        continue;
      }
      if (nuevas.some((l) => l.producto_id === p.id)) continue;
      nuevas.push({
        clave: `${p.id}-${Date.now()}-${nuevas.length}`,
        producto_id: p.id,
        nombre: p.nombre,
        unidad: p.unidad,
        cantidad: mostrarCantidad(r.cantidad),
        precio: miles(p.precio > 0 ? p.precio : r.precio_unitario),
      });
    }
    setLineas(nuevas);
    setRepetido(
      `Copié el pedido del ${formatearFecha(ultimo.fecha_entrega)} con los precios de hoy.` +
        (faltan > 0
          ? ` ${faltan} producto${faltan === 1 ? "" : "s"} ya no está${faltan === 1 ? "" : "n"} en el catálogo.`
          : ""),
    );
  }

  const [pegado, setPegado] = useState("");
  const [foto, setFoto] = useState<{ leyendo: boolean; aviso?: string; error?: string }>({
    leyendo: false,
  });

  const [arrastrando, setArrastrando] = useState(false);

  function elegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (archivo) void leerFoto(archivo);
  }

  /** Foto arrastrada o pegada (Ctrl+V): toma la primera imagen. */
  function imagenDe(datos: DataTransfer | null): File | null {
    for (const archivo of Array.from(datos?.files ?? []))
      if (archivo.type.startsWith("image/")) return archivo;
    for (const item of Array.from(datos?.items ?? []))
      if (item.kind === "file" && item.type.startsWith("image/")) return item.getAsFile();
    return null;
  }

  function pegarImagen(e: React.ClipboardEvent) {
    const imagen = imagenDe(e.clipboardData);
    if (!imagen || foto.leyendo) return;
    e.preventDefault();
    void leerFoto(imagen);
  }

  // Ctrl+V de una imagen en cualquier parte de la pantalla (no al editar un pedido).
  const leerFotoRef = useRef<(archivo: File) => void>(() => {});
  useEffect(() => {
    if (pedido) return;
    function alPegar(e: ClipboardEvent) {
      if (e.defaultPrevented) return;
      const imagen = imagenDe(e.clipboardData);
      if (!imagen) return;
      e.preventDefault();
      leerFotoRef.current(imagen);
    }
    document.addEventListener("paste", alPegar);
    return () => document.removeEventListener("paste", alPegar);
  }, [pedido]);

  useEffect(() => {
    leerFotoRef.current = (archivo) => void leerFoto(archivo);
  });

  async function leerFoto(original: File) {
    if (foto.leyendo) return;
    setFoto({ leyendo: true });
    const datos = new FormData();
    datos.set("foto", await achicarFoto(original, 1600, "pedido.jpg"));
    const r = await leerFotoPedido(datos).catch(() => ({
      error: "No pude leer la foto ahora. Probá de nuevo o pegá el texto a mano.",
      texto: undefined,
    }));
    if (r.texto) {
      setPegado((previo) => (previo.trim() ? `${previo.trim()}\n${r.texto}` : r.texto!));
      setFoto({
        leyendo: false,
        aviso: "Revisá el texto: corregí lo que no se entienda y después tocá Leer pedido.",
      });
    } else setFoto({ leyendo: false, error: r.error });
  }
  const [lectura, setLectura] = useState<{
    leidos: number;
    nuevos: string[];
    dudosos: string[];
    sinReconocer: string[];
    cliente: string | null;
  } | null>(null);

  function leerPegado() {
    const r = leerPedido(pegado, productos);
    let clienteLeido: string | null = null;
    if (r.cliente && !cliente) {
      const hallado = clientePorNombre(r.cliente, clientes);
      if (hallado) setCliente(hallado);
      else {
        setBuscarCliente(r.cliente.split(/\s+/)[0] ?? "");
        clienteLeido = r.cliente;
      }
    }
    const nuevas = lineas.map((l) => ({ ...l }));
    for (const renglon of r.renglones) {
      const p = productos.find((x) => x.id === renglon.producto.id)!;
      const existente = nuevas.find((l) => l.producto_id === p.id);
      if (existente) {
        const previa = interpretarCantidad(existente.cantidad) ?? 0;
        existente.cantidad = mostrarCantidad(previa + renglon.cantidad);
        continue;
      }
      nuevas.push({
        clave: `${p.id}-${Date.now()}-${nuevas.length}`,
        producto_id: p.id,
        nombre: p.nombre,
        unidad: p.unidad,
        cantidad: mostrarCantidad(renglon.cantidad),
        precio: miles(p.precio),
      });
    }
    for (const n of r.nuevos) {
      const existente = nuevas.find(
        (l) => l.nuevo && sinTildes(l.nombre) === sinTildes(n.nombre) && l.unidad === n.unidad,
      );
      if (existente) {
        const previa = interpretarCantidad(existente.cantidad) ?? 0;
        existente.cantidad = mostrarCantidad(previa + n.cantidad);
        continue;
      }
      nuevas.push(lineaNueva(n.nombre, n.unidad, mostrarCantidad(n.cantidad), nuevas.length));
    }
    setLineas(nuevas);
    setLectura({
      leidos: r.renglones.length + r.nuevos.length,
      nuevos: r.nuevos.map((n) => n.nombre),
      dudosos: r.renglones
        .filter((x) => x.dudoso)
        .map(
          (x) =>
            `"${x.linea}" → ${x.producto.nombre} ${mostrarCantidad(x.cantidad)} ${x.producto.unidad}`,
        ),
      sinReconocer: r.sinReconocer,
      cliente: clienteLeido,
    });
    setPegado("");
    setFoto({ leyendo: false });
  }

  const clientesFiltrados = useMemo(() => {
    const q = sinTildes(buscarCliente.trim());
    if (!q) return [];
    return clientes.filter((c) => sinTildes(`${c.nombre} ${c.zona ?? ""}`).includes(q)).slice(0, 8);
  }, [buscarCliente, clientes]);

  const productosFiltrados = useMemo(() => {
    const q = sinTildes(buscarProducto.trim());
    if (!q) return [];
    return productos.filter((p) => sinTildes(p.nombre).includes(q)).slice(0, 8);
  }, [buscarProducto, productos]);

  // Totales en vivo; una línea con datos inválidos cuenta como cero y se marca.
  const calculo = useMemo(() => {
    const renglones = lineas.map((l) => ({
      cantidad: interpretarCantidad(l.cantidad) ?? 0,
      precio_unitario: interpretarGs(l.precio || "0") ?? 0,
    }));
    return calcularTotales(renglones, sinEnvio ? 0 : (interpretarGs(envio || "0") ?? 0));
  }, [lineas, envio, sinEnvio]);

  function lineaNueva(nombre: string, unidad: string, cantidad: string, n: number): Linea {
    const claveNueva = crypto.randomUUID();
    return {
      clave: `nuevo-${claveNueva}-${n}`,
      producto_id: "",
      nuevo: { clave: claveNueva },
      nombre,
      unidad: unidad in UNIDADES ? unidad : "unidad",
      cantidad,
      precio: "",
    };
  }

  function agregarNuevo() {
    const nombre = buscarProducto.trim();
    if (nombre.length < 2) return;
    setBuscarProducto("");
    setLineas([
      ...lineas,
      lineaNueva(nombre[0]!.toUpperCase() + nombre.slice(1), "unidad", "1", lineas.length),
    ]);
  }

  function agregar(p: ProductoOpcion) {
    setBuscarProducto("");
    if (lineas.some((l) => l.producto_id === p.id)) return;
    setLineas([
      ...lineas,
      {
        clave: `${p.id}-${Date.now()}`,
        producto_id: p.id,
        nombre: p.nombre,
        unidad: p.unidad,
        cantidad: "1",
        precio: miles(p.precio),
      },
    ]);
  }

  function cambiar(
    claveLinea: string,
    campo: "cantidad" | "precio" | "nombre" | "unidad",
    valor: string,
  ) {
    setLineas(lineas.map((l) => (l.clave === claveLinea ? { ...l, [campo]: valor } : l)));
  }

  const datos = JSON.stringify({
    cliente_id: cliente?.id ?? "",
    fecha_entrega: fecha,
    envio: sinEnvio ? 0 : (interpretarGs(envio || "0") ?? -1),
    notas,
    renglones: lineas.map((l) => ({
      ...(l.id ? { id: l.id } : {}),
      ...(l.nuevo
        ? { nuevo: { clave: l.nuevo.clave, nombre: l.nombre, unidad: l.unidad } }
        : { producto_id: l.producto_id }),
      cantidad: l.cantidad,
      // Sin precio todavía: va en cero y se completa después.
      precio_unitario: l.precio.trim() === "" ? 0 : (interpretarGs(l.precio) ?? -1),
    })),
  });

  return (
    <form action={enviar} className="space-y-6">
      {clave ? <input type="hidden" name="clave" value={clave} /> : null}
      <input type="hidden" name="datos" value={datos} />

      {/* Pegar pedido */}
      {pedido ? null : (
        <details
          className="rounded-xl bg-white p-3 ring-1 ring-stone-200"
          open={!lectura && lineas.length === 0}
        >
          <summary className="cursor-pointer text-sm font-medium">
            Pegar pedido de WhatsApp o cargar una foto
          </summary>
          <div className="mt-2 space-y-2">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setArrastrando(true);
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastrando(false);
                const imagen = imagenDe(e.dataTransfer);
                if (imagen) void leerFoto(imagen);
                else setFoto({ leyendo: false, error: "Eso no es una foto. Arrastrá una imagen." });
              }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-4 text-center text-sm font-medium text-marca-800 hover:bg-marca-50 ${arrastrando ? "border-marca-700 bg-marca-50" : "border-marca-600"} ${foto.leyendo ? "pointer-events-none opacity-60" : ""}`}
            >
              <input
                type="file"
                accept="image/*"
                onChange={elegirFoto}
                disabled={foto.leyendo}
                className="sr-only"
              />
              <span>{foto.leyendo ? "Leyendo la foto…" : "📷 Cargar foto del pedido"}</span>
              {foto.leyendo ? null : (
                <span className="text-xs font-normal text-stone-500">
                  Tocá para elegirla, arrastrala acá o pegala con Ctrl+V
                </span>
              )}
            </label>
            {foto.aviso ? <p className="text-sm text-sky-900">{foto.aviso}</p> : null}
            {foto.error ? (
              <p role="alert" className="text-sm text-naranja-600">
                {foto.error}
              </p>
            ) : null}
            <textarea
              value={pegado}
              onChange={(e) => setPegado(e.target.value)}
              onPaste={pegarImagen}
              rows={6}
              placeholder={
                "Pedido 01 Nombre del cliente\n3 zanahorias\n1 kg batata\n1/2 cebolla blanca"
              }
              aria-label="Texto del pedido (pegado o leído de la foto)"
              className={estiloCampo}
            />
            <button
              type="button"
              onClick={leerPegado}
              disabled={!pegado.trim()}
              className="rounded-lg bg-marca-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-marca-800 disabled:opacity-50"
            >
              Leer pedido
            </button>
          </div>
        </details>
      )}
      {lectura ? (
        <div role="status" className="space-y-2 rounded-xl bg-sky-50 p-3 text-sm text-sky-950">
          <p>
            Se cargaron <strong>{lectura.leidos}</strong> producto{lectura.leidos === 1 ? "" : "s"}.
            Revisá cantidades y precios antes de guardar.
          </p>
          {lectura.cliente ? (
            <p>
              No encontré a &quot;{lectura.cliente}&quot; entre los clientes: elegilo abajo o
              cargalo.
            </p>
          ) : null}
          {lectura.dudosos.length > 0 ? (
            <div>
              <p className="font-medium">Revisá estos:</p>
              <ul className="list-disc pl-5">
                {lectura.dudosos.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {lectura.nuevos.length > 0 ? (
            <div>
              <p className="font-medium">
                No están en el catálogo, los copié igual (ponéles el precio cuando lo sepas):
              </p>
              <ul className="list-disc pl-5">
                {lectura.nuevos.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {lectura.sinReconocer.length > 0 ? (
            <div>
              <p className="font-medium text-naranja-600">No los reconocí, agregalos a mano:</p>
              <ul className="list-disc pl-5">
                {lectura.sinReconocer.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <button type="button" onClick={() => setLectura(null)} className="text-sky-800 underline">
            Listo
          </button>
        </div>
      ) : null}

      {/* Cliente */}
      <section>
        <h2 className="mb-1 text-sm font-medium">Cliente</h2>
        {cliente ? (
          <div className="flex items-center justify-between rounded-lg bg-white px-3 py-3 ring-1 ring-stone-300">
            <span>
              <span className="font-medium">{cliente.nombre}</span>
              {cliente.zona ? (
                <span className="text-sm text-stone-500"> · {cliente.zona}</span>
              ) : null}
            </span>
            {pedido ? null : (
              <button
                type="button"
                onClick={() => {
                  setCliente(null);
                  setRepetido(null);
                }}
                className="text-sm font-medium text-marca-700"
              >
                Cambiar
              </button>
            )}
          </div>
        ) : (
          <div className="relative">
            <input
              type="search"
              value={buscarCliente}
              onChange={(e) => setBuscarCliente(e.target.value)}
              placeholder="Buscar cliente por nombre o zona"
              aria-label="Buscar cliente"
              autoComplete="off"
              className={estiloCampo}
            />
            {clientesFiltrados.length > 0 ? (
              <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-stone-200">
                {clientesFiltrados.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setCliente(c);
                        setBuscarCliente("");
                      }}
                      className="block w-full px-3 py-3 text-left hover:bg-marca-50"
                    >
                      {c.nombre}
                      {c.zona ? <span className="text-sm text-stone-500"> · {c.zona}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : buscarCliente.trim() ? (
              <p className="mt-1 text-sm text-stone-500">
                No está.{" "}
                <Link href="/clientes/nuevo" className="text-marca-700 underline">
                  Cargar cliente nuevo
                </Link>
              </p>
            ) : null}
          </div>
        )}
      </section>

      {/* Repetir y aviso de duplicado */}
      {ayudaActual && ayudaActual.mismoDia.length > 0 ? (
        <p role="alert" className="rounded-xl bg-citrico-100 px-4 py-3 text-sm text-citrico-700">
          ⚠️ {cliente?.nombre} ya tiene{" "}
          {ayudaActual.mismoDia.length === 1
            ? "un pedido"
            : `${ayudaActual.mismoDia.length} pedidos`}{" "}
          para el {formatearFecha(fecha)}:{" "}
          {ayudaActual.mismoDia.map((p, i) => (
            <span key={p.id}>
              {i > 0 ? ", " : ""}
              <Link href={`/pedidos/${p.id}`} className="font-semibold underline">
                {p.numero}
              </Link>
            </span>
          ))}
          . Si es lo mismo, mejor agregá los productos ahí.
        </p>
      ) : null}
      {ayudaActual?.ultimo && ayudaActual.ultimo.renglones.length > 0 && !repetido ? (
        <button
          type="button"
          onClick={repetirUltimo}
          className="flex w-full items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-left ring-1 ring-marca-600 hover:bg-marca-50"
        >
          <span>
            <span className="block font-semibold text-marca-800">↻ Repetir su último pedido</span>
            <span className="block text-sm text-stone-600">
              {formatearFecha(ayudaActual.ultimo.fecha_entrega)} ·{" "}
              {ayudaActual.ultimo.renglones.length} producto
              {ayudaActual.ultimo.renglones.length === 1 ? "" : "s"} · con los precios de hoy
            </span>
          </span>
          <span aria-hidden className="text-xl text-marca-700">
            ›
          </span>
        </button>
      ) : null}
      {repetido ? (
        <p role="status" className="rounded-xl bg-marca-50 px-4 py-3 text-sm text-marca-800">
          {repetido} Revisá las cantidades.
        </p>
      ) : null}

      {/* Fecha */}
      <section>
        <label htmlFor="fecha_entrega" className="mb-1 block text-sm font-medium">
          Fecha de entrega
        </label>
        <input
          id="fecha_entrega"
          type="date"
          value={fecha}
          min={hoy}
          onChange={(e) => setFecha(e.target.value)}
          required
          className={estiloCampo}
        />
      </section>

      {/* Productos */}
      <section>
        <h2 className="mb-1 text-sm font-medium">Productos</h2>
        {lineas.length > 0 ? (
          <ul className="mb-3 divide-y divide-stone-100 rounded-xl bg-white ring-1 ring-stone-200">
            {lineas.map((l, i) => {
              const cantidadMal = interpretarCantidad(l.cantidad) === null;
              const precioMal = l.precio.trim() !== "" && interpretarGs(l.precio) === null;
              return (
                <li key={l.clave} className="space-y-2 px-3 py-3">
                  <div className="flex items-center justify-between gap-2">
                    {l.nuevo ? (
                      <div className="flex flex-1 items-center gap-2">
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-xs font-medium text-sky-900">
                          Nuevo
                        </span>
                        <input
                          value={l.nombre}
                          onChange={(e) => cambiar(l.clave, "nombre", e.target.value)}
                          aria-label="Nombre del producto nuevo"
                          className={`min-w-0 flex-1 rounded-md border px-2 py-1.5 text-base font-medium ${l.nombre.trim().length < 2 ? "border-red-400" : "border-stone-300"}`}
                        />
                        <select
                          value={l.unidad}
                          onChange={(e) => cambiar(l.clave, "unidad", e.target.value)}
                          aria-label={`Unidad de ${l.nombre}`}
                          className="rounded-md border border-stone-300 bg-white px-1 py-1.5 text-sm"
                        >
                          {Object.entries(UNIDADES).map(([valor, u]) => (
                            <option key={valor} value={valor}>
                              {u.nombre}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="font-medium">{l.nombre}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => setLineas(lineas.filter((x) => x.clave !== l.clave))}
                      aria-label={`Quitar ${l.nombre}`}
                      className="h-8 w-8 rounded-full text-stone-400 hover:bg-stone-100 hover:text-red-700"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="grid grid-cols-[1fr_1.2fr_1fr] items-center gap-2 text-sm">
                    <label className="flex items-center gap-1">
                      <input
                        value={l.cantidad}
                        onChange={(e) => cambiar(l.clave, "cantidad", e.target.value)}
                        inputMode="decimal"
                        aria-label={`Cantidad de ${l.nombre}`}
                        className={`w-full rounded-md border px-2 py-2 text-base ${cantidadMal ? "border-red-400" : "border-stone-300"}`}
                      />
                      <span className="text-stone-500">{l.unidad}</span>
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-stone-500">x Gs.</span>
                      <input
                        value={l.precio}
                        onChange={(e) => cambiar(l.clave, "precio", e.target.value)}
                        inputMode="numeric"
                        placeholder="después"
                        aria-label={`Precio de ${l.nombre}`}
                        className={`w-full rounded-md border px-2 py-2 text-base ${precioMal ? "border-red-400" : "border-stone-300"}`}
                      />
                    </label>
                    <span className="text-right font-medium tabular-nums">
                      {formatearGs(calculo.subtotales[i] ?? 0)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="relative">
          <input
            type="search"
            value={buscarProducto}
            onChange={(e) => setBuscarProducto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (productosFiltrados[0]) agregar(productosFiltrados[0]);
              }
            }}
            placeholder="+ Agregar producto (escribí para buscar)"
            aria-label="Agregar producto"
            autoComplete="off"
            className={estiloCampo}
          />
          {productosFiltrados.length > 0 ? (
            <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-stone-200">
              {productosFiltrados.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => agregar(p)}
                    className="flex w-full justify-between px-3 py-3 text-left hover:bg-marca-50"
                  >
                    <span>{p.nombre}</span>
                    <span className="text-sm text-stone-500 tabular-nums">
                      {formatearGs(p.precio)} / {p.unidad}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : buscarProducto.trim() ? (
            <p className="mt-1 text-sm text-stone-500">
              No está en el catálogo.{" "}
              <button type="button" onClick={agregarNuevo} className="text-marca-700 underline">
                Agregar &quot;{buscarProducto.trim()}&quot; igual
              </button>
            </p>
          ) : null}
        </div>
      </section>

      {/* Envío y notas */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="envio" className="mb-1 block text-sm font-medium">
            Envío (Gs.)
          </label>
          <input
            id="envio"
            value={sinEnvio ? "" : envio}
            onChange={(e) => setEnvio(e.target.value)}
            inputMode="numeric"
            placeholder={sinEnvio ? "Sin costo (Grupo Petra)" : "0"}
            disabled={sinEnvio}
            className={estiloCampo}
          />
        </div>
        <div>
          <label htmlFor="notas" className="mb-1 block text-sm font-medium">
            Notas
          </label>
          <input
            id="notas"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Ej.: tocar timbre, frutas no muy maduras"
            className={estiloCampo}
          />
        </div>
      </section>

      {/* Total */}
      <section className="rounded-xl bg-marca-50 p-4">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt>Productos</dt>
            <dd className="tabular-nums">{formatearGs(calculo.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Envío</dt>
            <dd className="tabular-nums">
              {sinEnvio ? "Sin costo" : formatearGs(interpretarGs(envio || "0") ?? 0)}
            </dd>
          </div>
          <div className="flex justify-between pt-1 text-lg font-semibold text-marca-800">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatearGs(calculo.total)}</dd>
          </div>
        </dl>
      </section>

      {estado.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {estado.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={volver}
          className="rounded-lg px-4 py-3 text-center text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={enviando || !cliente || lineas.length === 0}
          className="rounded-lg bg-marca-700 px-5 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-50"
        >
          {enviando ? "Guardando…" : pedido ? "Guardar cambios" : "Guardar pedido"}
        </button>
      </div>
    </form>
  );
}
