import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let ventas: string;
let administracion: string;
let producto: string;
/** Entrega de los pedidos de prueba: hoy según la base (una fecha fija vence y rompe la prueba). */
let ENTREGA: string;

async function rpc<T = unknown>(usuario: string, fn: (tx: postgres.TransactionSql) => Promise<T>) {
  return comoUsuario(sql, usuario, fn);
}

async function nuevoCliente(nombre: string) {
  return rpc(duenio, async (tx) => {
    const [f] =
      await tx`select public.crear_cliente(${randomUUID()}, ${tx.json({ nombre })}) as id`;
    return f!.id as string;
  });
}

/** Pedido de una sola línea por `monto` (cantidad 1), entregado y con precios cerrados. */
async function pedidoCerrado(cliente: string, monto: number, entrega: string) {
  return rpc(duenio, async (tx) => {
    const [f] = await tx`select public.crear_pedido(${randomUUID()}, ${tx.json({
      cliente_id: cliente,
      fecha_entrega: entrega,
      envio: 0,
      renglones: [{ producto_id: producto, cantidad: 1, precio_unitario: monto }],
    })}) as id`;
    const id = f!.id as string;
    await tx`select public.cerrar_pedido(${id})`;
    return id;
  });
}

async function cobrar(usuario: string, datos: Record<string, unknown>, clave = randomUUID()) {
  return rpc(usuario, async (tx) => {
    const [f] = await tx`select public.registrar_cobro(${clave}, ${tx.json(datos as never)}) as id`;
    return f!.id as string;
  });
}

const saldo = async (cliente: string) =>
  (
    await rpc(
      duenio,
      (tx) =>
        tx`select vendido, cobrado, saldo, pedidos_pendientes from saldos_clientes where cliente_id = ${cliente}`,
    )
  )[0];

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  sql = base.sql;
  borrar = base.borrar;
  duenio = await crearUsuario(sql, "duenio");
  ventas = await crearUsuario(sql, "ventas");
  administracion = await crearUsuario(sql, "administracion");
  const [h] = await sql`select lcf.hoy()::text as hoy`;
  ENTREGA = h!.hoy as string;
  producto = await rpc(duenio, async (tx) => {
    const [f] =
      await tx`select public.crear_producto(${randomUUID()}, ${tx.json({ nombre: "Canasta Prueba", unidad: "unidad", precio: 1000 })}) as id`;
    return f!.id as string;
  });
});

afterAll(async () => {
  await borrar?.();
});

describe("registrar cobro", () => {
  it("numera, guarda y descuenta del saldo", async () => {
    const c = await nuevoCliente("Cliente Cobro Uno");
    await pedidoCerrado(c, 74000, ENTREGA);
    const id = await cobrar(duenio, {
      cliente_id: c,
      monto: 50000,
      referencia: "OP-111",
      comprobante: `${c}/${randomUUID()}.jpg`,
    });
    const [cobro] = await sql`select numero, monto, medio, estado from cobros where id = ${id}`;
    expect(cobro).toMatchObject({
      numero: "COB-00001",
      monto: "50000",
      medio: "transferencia",
      estado: "vigente",
    });
    expect(await saldo(c)).toMatchObject({
      vendido: "74000",
      cobrado: "50000",
      saldo: "24000",
      pedidos_pendientes: 1,
    });
  });

  it("es idempotente: la misma clave no duplica", async () => {
    const c = await nuevoCliente("Cliente Cobro Dos");
    const clave = randomUUID();
    const a = await cobrar(duenio, { cliente_id: c, monto: 1000, medio: "efectivo" }, clave);
    const b = await cobrar(duenio, { cliente_id: c, monto: 1000, medio: "efectivo" }, clave);
    expect(a).toBe(b);
    const [n] = await sql`select count(*)::int as n from cobros where cliente_id = ${c}`;
    expect(n!.n).toBe(1);
  });

  it("no deja cargar dos veces el mismo número de operación al mismo cliente", async () => {
    const c = await nuevoCliente("Cliente Cobro Tres");
    await cobrar(duenio, { cliente_id: c, monto: 1000, referencia: "ABC-1" });
    await expect(
      cobrar(duenio, { cliente_id: c, monto: 1000, referencia: " abc-1 " }),
    ).rejects.toThrow(/número de operación/);
    const otro = await nuevoCliente("Cliente Cobro Tres B");
    await expect(
      cobrar(duenio, { cliente_id: otro, monto: 1000, referencia: "ABC-1" }),
    ).rejects.toThrow(/número de operación/);
  });

  it("rechaza cero, negativos y fechas anteriores al inicio", async () => {
    const c = await nuevoCliente("Cliente Cobro Cuatro");
    await expect(cobrar(duenio, { cliente_id: c, monto: 0, medio: "efectivo" })).rejects.toThrow();
    await expect(cobrar(duenio, { cliente_id: c, monto: -5, medio: "efectivo" })).rejects.toThrow();
    await expect(
      cobrar(duenio, { cliente_id: c, monto: 1000, fecha: "2026-11-30", medio: "efectivo" }),
    ).rejects.toThrow(/anterior al inicio/);
  });

  it("acepta montos grandes en guaraníes enteros", async () => {
    const c = await nuevoCliente("Cliente Cobro Cinco");
    const id = await cobrar(duenio, { cliente_id: c, monto: 999999999999, medio: "efectivo" });
    const [f] = await sql`select monto from cobros where id = ${id}`;
    expect(f!.monto).toBe("999999999999");
  });

  it("solo con permiso: ventas no registra ni ve cobros; administración registra", async () => {
    const c = await nuevoCliente("Cliente Cobro Seis");
    await expect(
      cobrar(ventas, { cliente_id: c, monto: 1000, medio: "efectivo" }),
    ).rejects.toThrow();
    await cobrar(administracion, { cliente_id: c, monto: 1000, medio: "efectivo" });
    const vistos = await rpc(ventas, (tx) => tx`select id from cobros`);
    expect(vistos).toHaveLength(0);
    const saldos = await rpc(ventas, (tx) => tx`select * from saldos_clientes`);
    expect(saldos).toHaveLength(0);
    const cobranza = await rpc(ventas, (tx) => tx`select * from cobranza_pedidos`);
    expect(cobranza).toHaveLength(0);
    await expect(
      comoUsuario(sql, null, (tx) => tx`select * from saldos_clientes`),
    ).rejects.toThrow();
  });

  it("no se puede escribir la tabla directo ni borrar", async () => {
    const c = await nuevoCliente("Cliente Cobro Siete");
    const id = await cobrar(duenio, { cliente_id: c, monto: 1000, medio: "efectivo" });
    await expect(
      rpc(duenio, (tx) => tx`update cobros set monto = 1 where id = ${id}`),
    ).rejects.toThrow();
    await expect(sql`delete from cobros where id = ${id}`).rejects.toThrow();
  });

  it("deja auditoría", async () => {
    const c = await nuevoCliente("Cliente Cobro Ocho");
    const id = await cobrar(duenio, { cliente_id: c, monto: 1000, medio: "efectivo" });
    const [a] =
      await sql`select count(*)::int as n from auditoria where tabla = 'cobros' and registro_id = ${id}`;
    expect(a!.n).toBeGreaterThan(0);
  });
});

describe("transferencias y comprobantes", () => {
  it("una transferencia necesita número de operación o comprobante", async () => {
    const c = await nuevoCliente("Cliente Sin Dato");
    await expect(
      cobrar(duenio, { cliente_id: c, monto: 1000, medio: "transferencia" }),
    ).rejects.toThrow();
    await cobrar(duenio, { cliente_id: c, monto: 1000, medio: "efectivo" });
  });

  it("el comprobante va en la carpeta del cliente y no se usa dos veces", async () => {
    const c = await nuevoCliente("Cliente Foto");
    const otro = await nuevoCliente("Cliente Foto B");
    const foto = `${c}/${randomUUID()}.jpg`;
    await expect(
      cobrar(duenio, { cliente_id: otro, monto: 1000, comprobante: foto }),
    ).rejects.toThrow();
    await expect(
      cobrar(duenio, { cliente_id: c, monto: 1000, comprobante: "no-es-una-ruta.jpg" }),
    ).rejects.toThrow();
    await cobrar(duenio, { cliente_id: c, monto: 1000, comprobante: foto });
    await expect(cobrar(duenio, { cliente_id: c, monto: 1000, comprobante: foto })).rejects.toThrow(
      /comprobante ya está cargado/,
    );
  });

  it("no acepta fechas futuras", async () => {
    const c = await nuevoCliente("Cliente Futuro");
    await expect(
      cobrar(duenio, { cliente_id: c, monto: 1000, medio: "efectivo", fecha: "2099-01-01" }),
    ).rejects.toThrow(/futura/);
  });
});

describe("anular cobro", () => {
  it("con motivo; vuelve a sumar al saldo y libera el número de operación", async () => {
    const c = await nuevoCliente("Cliente Anula");
    await pedidoCerrado(c, 30000, ENTREGA);
    const id = await cobrar(duenio, { cliente_id: c, monto: 30000, referencia: "R-9" });
    expect((await saldo(c))!.saldo).toBe("0");
    await expect(
      rpc(duenio, (tx) => tx`select public.anular_cobro(${id}, ${"x"})`),
    ).rejects.toThrow(/motivo/);
    await expect(
      rpc(
        administracion,
        (tx) => tx`select public.anular_cobro(${id}, ${"Cargado al cliente equivocado"})`,
      ),
    ).rejects.toThrow();
    await rpc(
      duenio,
      (tx) => tx`select public.anular_cobro(${id}, ${"Cargado al cliente equivocado"})`,
    );
    expect((await saldo(c))!.saldo).toBe("30000");
    await cobrar(duenio, { cliente_id: c, monto: 30000, referencia: "R-9" });
    await expect(
      rpc(duenio, (tx) => tx`select public.anular_cobro(${id}, ${"otra vez"})`),
    ).rejects.toThrow(/ya está anulado/);
  });
});

describe("saldos y cobranza por pedido", () => {
  it("cubre del pedido más viejo al más nuevo y solo cuenta pedidos cerrados", async () => {
    const c = await nuevoCliente("Cliente Orden");
    const viejo = await pedidoCerrado(c, 10000, ENTREGA);
    const nuevo = await pedidoCerrado(c, 20000, ENTREGA); // misma fecha: decide el número
    // Pedido sin cerrar: no es deuda todavía.
    await rpc(
      duenio,
      (tx) =>
        tx`select public.crear_pedido(${randomUUID()}, ${tx.json({
          cliente_id: c,
          fecha_entrega: "2026-12-11",
          envio: 0,
          renglones: [{ producto_id: producto, cantidad: 1, precio_unitario: 99000 }],
        })})`,
    );
    await cobrar(duenio, { cliente_id: c, monto: 15000, medio: "efectivo" });
    const filas = await rpc(
      duenio,
      (tx) =>
        tx`select pedido_id, cubierto, pendiente from cobranza_pedidos where cliente_id = ${c} order by fecha_entrega, numero`,
    );
    expect(filas.map((f) => [f.pedido_id, f.cubierto, f.pendiente])).toEqual([
      [viejo, "10000", "0"],
      [nuevo, "5000", "15000"],
    ]);
    expect(await saldo(c)).toMatchObject({
      vendido: "30000",
      cobrado: "15000",
      saldo: "15000",
      pedidos_pendientes: 1,
    });
  });

  it("un pedido reabierto deja de contar", async () => {
    const c = await nuevoCliente("Cliente Reabre");
    const id = await pedidoCerrado(c, 10000, ENTREGA);
    expect((await saldo(c))!.saldo).toBe("10000");
    await rpc(duenio, (tx) => tx`select public.reabrir_pedido(${id}, ${"Corrijo un precio"})`);
    expect(await saldo(c)).toBeUndefined();
  });

  it("un cliente con cobros y sin pedidos queda a favor", async () => {
    const c = await nuevoCliente("Cliente Adelanta");
    await cobrar(duenio, { cliente_id: c, monto: 5000, medio: "efectivo" });
    expect(await saldo(c)).toMatchObject({ vendido: "0", saldo: "-5000", pedidos_pendientes: 0 });
  });

  it("un pago de más queda como saldo a favor", async () => {
    const c = await nuevoCliente("Cliente A Favor");
    await pedidoCerrado(c, 10000, ENTREGA);
    await cobrar(duenio, { cliente_id: c, monto: 12000, medio: "efectivo" });
    expect(await saldo(c)).toMatchObject({ saldo: "-2000", pedidos_pendientes: 0 });
  });

  it("entregas por ciclo se guarda en el cliente con límites", async () => {
    const c = await nuevoCliente("Empresa Ciclo");
    await rpc(duenio, (tx) => tx`update clientes set entregas_por_ciclo = 8 where id = ${c}`);
    const [f] = await rpc(
      duenio,
      (tx) => tx`select entregas_por_ciclo from saldos_clientes where cliente_id = ${c}`,
    );
    expect(f).toBeUndefined(); // sin ventas ni cobros no aparece en saldos
    await expect(
      rpc(duenio, (tx) => tx`update clientes set entregas_por_ciclo = 0 where id = ${c}`),
    ).rejects.toThrow();
  });
});

describe("comprobantes", () => {
  it("el bucket es privado y solo quien puede ver cobros lee los archivos", async () => {
    const [b] = await sql`select public from storage.buckets where id = 'comprobantes'`;
    expect(b!.public).toBe(false);
    await sql`insert into storage.objects (bucket_id, name) values ('comprobantes', 'x/y.jpg')`;
    const ruta = `${randomUUID()}/${randomUUID()}.jpg`;
    await rpc(
      administracion,
      (tx) => tx`insert into storage.objects (bucket_id, name) values ('comprobantes', ${ruta})`,
    );
    await expect(
      rpc(
        duenio,
        (tx) =>
          tx`insert into storage.objects (bucket_id, name) values ('comprobantes', 'otra/cosa.exe')`,
      ),
    ).rejects.toThrow();
    const vistosVentas = await rpc(ventas, (tx) => tx`select name from storage.objects`);
    expect(vistosVentas).toHaveLength(0);
    const vistosDuenio = await rpc(duenio, (tx) => tx`select name from storage.objects`);
    expect(vistosDuenio).toHaveLength(2);
    await expect(
      rpc(
        ventas,
        (tx) =>
          tx`insert into storage.objects (bucket_id, name) values ('comprobantes', 'a/b.jpg')`,
      ),
    ).rejects.toThrow();
  });
});
