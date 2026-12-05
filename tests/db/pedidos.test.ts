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

  it("sigue el flujo tomado → confirmado → entregado y luego no se modifica", async () => {
    const id = await crearPedido(ventas, basico());
    await rpc(ventas, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'confirmado')`);
    await expect(
      rpc(ventas, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'entregado')`),
    ).rejects.toThrow(/permiso/);
    await rpc(reparto, (tx) => tx`select public.cambiar_estado_pedido(${id}, 'entregado')`);
    const [p] = await sql`select estado, entregado_por from pedidos where id = ${id}`;
    expect(p).toMatchObject({ estado: "entregado", entregado_por: reparto });
    await expect(
      rpc(ventas, (tx) => tx`select public.actualizar_pedido(${id}, ${tx.json(basico())})`),
    ).rejects.toThrow(/ya no se puede modificar/);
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
