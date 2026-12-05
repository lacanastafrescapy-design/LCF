import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let ventas: string;
let reparto: string;
let cliente: string;
let tomate: string;
let lechuga: string;

const ENTREGA = "2026-12-20";

async function rpc<T = unknown>(usuario: string, fn: (tx: postgres.TransactionSql) => Promise<T>) {
  return comoUsuario(sql, usuario, fn);
}

async function crearPedido(usuario: string, datos: Record<string, unknown>, clave = randomUUID()) {
  return rpc(usuario, async (tx) => {
    const [f] = await tx<
      { id: string }[]
    >`select public.crear_pedido(${clave}, ${tx.json(datos as never)}) as id`;
    return f!.id;
  });
}

const basico = () => ({
  cliente_id: cliente,
  fecha_entrega: ENTREGA,
  envio: 20000,
  renglones: [
    { producto_id: tomate, cantidad: 2.5 },
    { producto_id: lechuga, cantidad: 3, precio_unitario: 5000 },
  ],
});

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  sql = base.sql;
  borrar = base.borrar;
  duenio = await crearUsuario(sql, "duenio");
  ventas = await crearUsuario(sql, "ventas");
  reparto = await crearUsuario(sql, "reparto");
  cliente = await rpc(duenio, async (tx) => {
    const [f] =
      await tx`select public.crear_cliente(${randomUUID()}, ${tx.json({ nombre: "Cliente de Prueba" })}) as id`;
    return f!.id as string;
  });
  const producto = (nombre: string, precio: number) =>
    rpc(duenio, async (tx) => {
      const [f] =
        await tx`select public.crear_producto(${randomUUID()}, ${tx.json({ nombre, unidad: "kg", precio })}) as id`;
      return f!.id as string;
    });
  tomate = await producto("Tomate Prueba", 15000);
  lechuga = await producto("Lechuga Prueba", 5500);
});

afterAll(async () => {
  await borrar?.();
});

describe("tomar pedido", () => {
  it("calcula subtotales y total con el precio del catálogo o el indicado", async () => {
    const id = await crearPedido(ventas, basico());
    const [p] =
      await sql`select numero, estado, subtotal, envio, total from pedidos where id = ${id}`;
    expect(p).toMatchObject({
      numero: "PED-000001",
      estado: "tomado",
      subtotal: "52500",
      envio: "20000",
      total: "72500",
    });
    const r =
      await sql`select descripcion, cantidad, precio_unitario, subtotal from pedido_renglones where pedido_id = ${id} order by orden`;
    expect(r.map((x) => [x.descripcion, x.cantidad, x.precio_unitario, x.subtotal])).toEqual([
      ["Tomate Prueba", "2.500", "15000", "37500"],
      ["Lechuga Prueba", "3.000", "5000", "15000"],
    ]);
  });

  it("la misma clave no crea dos pedidos", async () => {
    const clave = randomUUID();
    const a = await crearPedido(ventas, basico(), clave);
    const b = await crearPedido(ventas, basico(), clave);
    expect(b).toBe(a);
    const [n] = await sql`select count(*)::int as n from pedido_renglones where pedido_id = ${a}`;
    expect(n!.n).toBe(2);
  });

  it("exige productos, cantidades positivas y fecha válida", async () => {
    await expect(crearPedido(ventas, { ...basico(), renglones: [] })).rejects.toThrow(
      /al menos un producto/,
    );
    await expect(
      crearPedido(ventas, { ...basico(), renglones: [{ producto_id: tomate, cantidad: 0 }] }),
    ).rejects.toThrow(/mayor a cero/);
    await expect(crearPedido(ventas, { ...basico(), fecha_entrega: "2026-11-30" })).rejects.toThrow(
      /anterior|pedidos_entrega_posterior/,
    );
  });

  it("cambiar el precio del catálogo no altera pedidos existentes", async () => {
    const id = await crearPedido(ventas, basico());
    await sql`update productos set precio = 99000 where id = ${tomate}`;
    const [p] = await sql`select total from pedidos where id = ${id}`;
    expect(p!.total).toBe("72500");
    await sql`update productos set precio = 15000 where id = ${tomate}`;
  });

  it("reparto no toma pedidos y nadie escribe directo en las tablas", async () => {
    await expect(crearPedido(reparto, basico())).rejects.toThrow(/permiso/);
    await expect(
      rpc(
        duenio,
        (tx) => tx`insert into pedidos (cliente_id, fecha_entrega) values (${cliente}, ${ENTREGA})`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(rpc(duenio, (tx) => tx`update pedidos set total = 1`)).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("modificar y cambiar de estado", () => {
  it("modifica renglones: los quitados quedan inactivos y el total se recalcula", async () => {
    const id = await crearPedido(ventas, basico());
    const [tom] =
      await sql`select id from pedido_renglones where pedido_id = ${id} and producto_id = ${tomate}`;
    await rpc(
      ventas,
      (tx) =>
        tx`select public.actualizar_pedido(${id}, ${tx.json({
          fecha_entrega: ENTREGA,
          envio: 0,
          renglones: [{ id: tom!.id, producto_id: tomate, cantidad: 1 }],
        })})`,
    );
    const [p] = await sql`select total from pedidos where id = ${id}`;
    expect(p!.total).toBe("15000");
    const r =
      await sql`select activo from pedido_renglones where pedido_id = ${id} order by orden, activo`;
    expect(r.map((x) => x.activo).sort()).toEqual([false, true]);
  });

  it("sigue el flujo tomado → confirmado → entregado y se puede corregir hasta cerrar", async () => {
    const id = await crearPedido(ventas, basico());
    await rpc(ventas, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'confirmado')`);
    await expect(
      rpc(ventas, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'entregado')`),
    ).rejects.toThrow(/permiso/);
    await rpc(reparto, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'entregado')`);
    const [p] = await sql`select estado, entregado_por from pedidos where id = ${id}`;
    expect(p).toMatchObject({ estado: "entregado", entregado_por: reparto });
    // Entregado todavía se corrige (precios reales), pero solo quien puede cerrar; cerrado ya no.
    await expect(
      rpc(ventas, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(basico())})`),
    ).rejects.toThrow(/permiso/);
    await rpc(duenio, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(basico())})`);
    await rpc(duenio, (tx) => tx`select public.cerrar_pedido(${id})`);
    await expect(
      rpc(ventas, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(basico())})`),
    ).rejects.toThrow(/cerrado/);
    await expect(
      rpc(duenio, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'tomado')`),
    ).rejects.toThrow(/No se puede pasar/);
  });

  it("anular exige motivo y permiso", async () => {
    const id = await crearPedido(ventas, basico());
    await expect(
      rpc(ventas, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'anulado', 'Se canceló')`),
    ).rejects.toThrow(/permiso/);
    await expect(
      rpc(duenio, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'anulado', '')`),
    ).rejects.toThrow(/motivo/);
    await rpc(
      duenio,
      (tx) => tx`select public.cambiar_estado_pedido(${id}, 'anulado', 'El cliente canceló')`,
    );
    const [p] =
      await sql`select estado, anulado_por, motivo_anulacion from pedidos where id = ${id}`;
    expect(p).toMatchObject({
      estado: "anulado",
      anulado_por: duenio,
      motivo_anulacion: "El cliente canceló",
    });
  });

  it("nada se borra y todo queda auditado", async () => {
    const id = await crearPedido(ventas, basico());
    await expect(sql`delete from pedidos where id = ${id}`).rejects.toThrow(/no admite delete/);
    await expect(sql`delete from pedido_renglones where pedido_id = ${id}`).rejects.toThrow(
      /no admite delete/,
    );
    const a =
      await sql`select accion from auditoria where tabla = 'pedidos' and registro_id = ${id}`;
    expect(a.length).toBeGreaterThan(0);
  });
});

describe("actividad de clientes", () => {
  it("muestra el último pedido sin contar anulados y respeta permisos", async () => {
    const filas = await comoUsuario(
      sql,
      ventas,
      (tx) =>
        tx`select ultimo_pedido::text, cantidad_pedidos::int from actividad_clientes where id = ${cliente}`,
    );
    expect(filas[0]).toMatchObject({ ultimo_pedido: ENTREGA });
    expect(filas[0]!.cantidad_pedidos).toBeGreaterThan(0);
    await expect(
      comoUsuario(sql, null, (tx) => tx`select * from actividad_clientes`),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("costos del proveedor, cierre y ajustes", () => {
  it("guarda el costo unitario, calcula costo del pedido y si está completo", async () => {
    const id = await crearPedido(ventas, basico());
    const [p0] = await sql`select costo, costo_completo from pedidos where id = ${id}`;
    expect(p0).toMatchObject({ costo: "0", costo_completo: false });
    const rs = await sql<
      { id: string; producto_id: string }[]
    >`select id, producto_id from pedido_renglones where pedido_id = ${id} and activo order by orden`;
    const datos = (costoLechuga: number | null) => ({
      ...basico(),
      renglones: [
        {
          id: rs[0]!.id,
          producto_id: tomate,
          cantidad: 2.5,
          precio_unitario: 16000,
          costo_unitario: 12000,
        },
        {
          id: rs[1]!.id,
          producto_id: lechuga,
          cantidad: 3,
          precio_unitario: 5000,
          costo_unitario: costoLechuga,
        },
      ],
    });
    await rpc(duenio, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(datos(null))})`);
    const [p1] =
      await sql`select subtotal, costo, costo_completo, total from pedidos where id = ${id}`;
    expect(p1).toMatchObject({
      subtotal: "55000",
      costo: "30000",
      costo_completo: false,
      total: "75000",
    });
    await rpc(duenio, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(datos(3333))})`);
    const [p2] = await sql`select costo, costo_completo from pedidos where id = ${id}`;
    // 3 × 3.333 = 9.999 → costo 39.999
    expect(p2).toMatchObject({ costo: "39999", costo_completo: true });
    // Si el renglón no trae costo, conserva el que tenía.
    await rpc(duenio, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(basico())})`);
  });

  it("cerrar bloquea, es idempotente y reabrir exige permiso y motivo", async () => {
    const id = await crearPedido(ventas, basico());
    await expect(rpc(ventas, (tx) => tx`select public.cerrar_pedido(${id})`)).rejects.toThrow(
      /permiso/,
    );
    await rpc(duenio, (tx) => tx`select public.cerrar_pedido(${id})`);
    await rpc(duenio, (tx) => tx`select public.cerrar_pedido(${id})`);
    const [p] = await sql`select cerrado_en, cerrado_por from pedidos where id = ${id}`;
    expect(p!.cerrado_en).not.toBeNull();
    expect(p!.cerrado_por).toBe(duenio);
    await expect(
      rpc(ventas, (tx) => tx`select public.reabrir_pedido(${id}, 'Juanca corrigió')`),
    ).rejects.toThrow(/permiso/);
    await expect(rpc(duenio, (tx) => tx`select public.reabrir_pedido(${id}, '')`)).rejects.toThrow(
      /motivo/,
    );
    await rpc(duenio, (tx) => tx`select public.reabrir_pedido(${id}, 'Juanca corrigió')`);
    const [q] =
      await sql`select cerrado_en, motivo_reapertura, reabierto_por from pedidos where id = ${id}`;
    expect(q).toMatchObject({
      cerrado_en: null,
      motivo_reapertura: "Juanca corrigió",
      reabierto_por: duenio,
    });
    await rpc(ventas, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(basico())})`);
  });

  it("anular un pedido cerrado lo saca del cierre; uno anulado no se cierra", async () => {
    const id = await crearPedido(ventas, basico());
    await rpc(duenio, (tx) => tx`select public.cerrar_pedido(${id})`);
    await rpc(duenio, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'anulado', 'Canceló')`);
    const [p] = await sql`select estado, cerrado_en from pedidos where id = ${id}`;
    expect(p).toMatchObject({ estado: "anulado", cerrado_en: null });
    await expect(rpc(duenio, (tx) => tx`select public.cerrar_pedido(${id})`)).rejects.toThrow(
      /anulado/,
    );
  });

  it("ajustes: todos leen, solo dueño o socio cambian, y no se borran", async () => {
    const leer = (u: string) =>
      rpc(u, (tx) => tx`select margen_porcentaje, redondeo from public.ajustes`);
    expect(await leer(ventas)).toHaveLength(1);
    await rpc(ventas, (tx) => tx`update public.ajustes set margen_porcentaje = 99`);
    const [a] = await sql`select margen_porcentaje from ajustes`;
    expect(a!.margen_porcentaje).toBe("0.00");
    await rpc(duenio, (tx) => tx`update public.ajustes set margen_porcentaje = 25, redondeo = 500`);
    const [b] = await sql`select margen_porcentaje, redondeo from ajustes`;
    expect(b).toMatchObject({ margen_porcentaje: "25.00", redondeo: 500 });
    await expect(rpc(duenio, (tx) => tx`update public.ajustes set redondeo = 7`)).rejects.toThrow();
    await expect(sql`delete from ajustes`).rejects.toThrow();
  });
});

describe("Grupo Petra", () => {
  it("no paga envío", async () => {
    const petra = await rpc(duenio, async (tx) => {
      const [f] =
        await tx`select public.crear_cliente(${randomUUID()}, ${tx.json({ nombre: "Vecina Petra Prueba", tipo: "petra" })}) as id`;
      return f!.id as string;
    });
    await expect(crearPedido(ventas, { ...basico(), cliente_id: petra })).rejects.toThrow(
      /Grupo Petra/,
    );
    const id = await crearPedido(ventas, { ...basico(), cliente_id: petra, envio: 0 });
    const [p] = await sql`select envio, total, subtotal from pedidos where id = ${id}`;
    expect(p!.envio).toBe("0");
    expect(p!.total).toBe(p!.subtotal);
  });
});

describe("pedido al proveedor", () => {
  const FECHA = "2026-12-22";
  async function proveedor(usuario: string, clave = randomUUID()) {
    return rpc(usuario, async (tx) => {
      const [f] =
        await tx`select public.crear_proveedor(${clave}, ${tx.json({ nombre: "Proveedor Prueba", telefono: "595981999999" })}) as id`;
      return f!.id as string;
    });
  }
  const armar = (usuario: string, prov: string, clave = randomUUID(), fecha = FECHA) =>
    rpc(usuario, async (tx) => {
      const [f] = await tx`select public.armar_pedido_proveedor(${clave}, ${prov}, ${fecha}) as id`;
      return f!.id as string;
    });

  it("solo dueño o socio crean proveedores, sin duplicar con la misma clave", async () => {
    await expect(proveedor(ventas)).rejects.toThrow(/permiso/);
    const clave = randomUUID();
    const a = await proveedor(duenio, clave);
    expect(await proveedor(duenio, clave)).toBe(a);
    const [p] = await sql`select numero from proveedores where id = ${a}`;
    expect(p!.numero).toMatch(/^PRV-\d{4}$/);
  });

  it("junta los pedidos sin enviar de la fecha, los confirma y no los repite", async () => {
    const prov = await proveedor(duenio);
    const p1 = await crearPedido(ventas, { ...basico(), fecha_entrega: FECHA });
    const p2 = await crearPedido(ventas, { ...basico(), fecha_entrega: FECHA });
    const otro = await crearPedido(ventas, { ...basico(), fecha_entrega: "2026-12-23" });
    await expect(armar(ventas, prov)).rejects.toThrow(/permiso/);
    const clave = randomUUID();
    const oc = await armar(duenio, prov, clave);
    expect(await armar(duenio, prov, clave)).toBe(oc);
    const filas =
      await sql`select id, estado, pedido_proveedor_id from pedidos where id in ${sql([p1, p2, otro])}`;
    const por = Object.fromEntries(filas.map((f) => [f.id, f]));
    expect(por[p1]).toMatchObject({ estado: "confirmado", pedido_proveedor_id: oc });
    expect(por[p2]).toMatchObject({ estado: "confirmado", pedido_proveedor_id: oc });
    expect(por[otro]).toMatchObject({ estado: "tomado", pedido_proveedor_id: null });
    await expect(armar(duenio, prov)).rejects.toThrow(/No hay pedidos nuevos/);
    // Un pedido que llega tarde va en un segundo pedido al proveedor.
    const tarde = await crearPedido(ventas, { ...basico(), fecha_entrega: FECHA });
    const oc2 = await armar(duenio, prov);
    expect(oc2).not.toBe(oc);
    const [t] = await sql`select pedido_proveedor_id from pedidos where id = ${tarde}`;
    expect(t!.pedido_proveedor_id).toBe(oc2);
  });

  it("los proveedores no se borran", async () => {
    const prov = await proveedor(duenio);
    await expect(sql`delete from proveedores where id = ${prov}`).rejects.toThrow();
  });
});
