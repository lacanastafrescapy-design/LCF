import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let ventas: string;
let administracion: string;
let proveedor: string;
let cliente: string;
let otroCliente: string;
let pedido: string;

const rpc = <T = unknown>(u: string, fn: (tx: postgres.TransactionSql) => Promise<T>) =>
  comoUsuario(sql, u, fn);

const egreso = (u: string, datos: Record<string, unknown>, clave = randomUUID()) =>
  rpc(u, async (tx) => {
    const [f] =
      await tx`select public.registrar_egreso(${clave}, ${tx.json(datos as never)}) as id`;
    return f!.id as string;
  });

const factura = (u: string, datos: Record<string, unknown>, clave = randomUUID()) =>
  rpc(u, async (tx) => {
    const [f] =
      await tx`select public.registrar_factura(${clave}, ${tx.json(datos as never)}) as id`;
    return f!.id as string;
  });

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  sql = base.sql;
  borrar = base.borrar;
  duenio = await crearUsuario(sql, "duenio");
  ventas = await crearUsuario(sql, "ventas");
  administracion = await crearUsuario(sql, "administracion");
  proveedor = await rpc(duenio, async (tx) => {
    const [f] =
      await tx`select public.crear_proveedor(${randomUUID()}, ${tx.json({ nombre: "Proveedor Prueba" })}) as id`;
    return f!.id as string;
  });
  const nuevoCliente = (nombre: string) =>
    rpc(duenio, async (tx) => {
      const [f] =
        await tx`select public.crear_cliente(${randomUUID()}, ${tx.json({ nombre })}) as id`;
      return f!.id as string;
    });
  cliente = await nuevoCliente("Cliente Factura");
  otroCliente = await nuevoCliente("Otro Cliente Factura");
  const producto = await rpc(duenio, async (tx) => {
    const [f] =
      await tx`select public.crear_producto(${randomUUID()}, ${tx.json({ nombre: "Producto Prueba", unidad: "kg", precio: 10000 })}) as id`;
    return f!.id as string;
  });
  // Entrega hoy según la base: una fecha fija vence y rompe la prueba.
  const [h] = await sql`select lcf.hoy()::text as hoy`;
  const entrega = h!.hoy as string;
  pedido = await rpc(duenio, async (tx) => {
    const [f] = await tx`select public.crear_pedido(${randomUUID()}, ${tx.json({
      cliente_id: cliente,
      fecha_entrega: entrega,
      envio: 0,
      renglones: [{ producto_id: producto, cantidad: 1 }],
    })}) as id`;
    return f!.id as string;
  });
});

afterAll(async () => {
  await borrar?.();
});

describe("egresos", () => {
  it("registra gastos y pagos a proveedor con número", async () => {
    const id = await egreso(duenio, { categoria: "combustible", monto: 50000 });
    const pago = await egreso(duenio, {
      categoria: "proveedor",
      proveedor_id: proveedor,
      monto: 540000,
    });
    const filas =
      await sql`select numero, categoria, monto, medio from egresos where id in (${id}, ${pago}) order by numero`;
    expect(filas.map((f) => [f.numero, f.categoria, f.monto, f.medio])).toEqual([
      ["EGR-00001", "combustible", "50000", "efectivo"],
      ["EGR-00002", "proveedor", "540000", "efectivo"],
    ]);
  });

  it("valida categoría, proveedor, descripción, monto y fechas", async () => {
    await expect(egreso(duenio, { categoria: "fiesta", monto: 1 })).rejects.toThrow();
    await expect(egreso(duenio, { categoria: "proveedor", monto: 1 })).rejects.toThrow();
    await expect(
      egreso(duenio, { categoria: "combustible", proveedor_id: proveedor, monto: 1 }),
    ).rejects.toThrow();
    await expect(egreso(duenio, { categoria: "otros", monto: 1 })).rejects.toThrow();
    await expect(egreso(duenio, { categoria: "combustible", monto: 0 })).rejects.toThrow();
    await expect(
      egreso(duenio, { categoria: "combustible", monto: 1, fecha: "2026-11-30" }),
    ).rejects.toThrow(/anterior/);
    await expect(
      egreso(duenio, { categoria: "combustible", monto: 1, fecha: "2099-01-01" }),
    ).rejects.toThrow(/futura/);
  });

  it("idempotente y comprobante único", async () => {
    const clave = randomUUID();
    const a = await egreso(duenio, { categoria: "envases", monto: 1000 }, clave);
    const b = await egreso(duenio, { categoria: "envases", monto: 1000 }, clave);
    expect(a).toBe(b);
    const foto = `egresos/${randomUUID()}.jpg`;
    await egreso(duenio, { categoria: "combustible", monto: 1000, comprobante: foto });
    await expect(
      egreso(duenio, { categoria: "combustible", monto: 1000, comprobante: foto }),
    ).rejects.toThrow(/comprobante ya está cargado/);
    await expect(
      egreso(duenio, { categoria: "combustible", monto: 1000, comprobante: "facturas/x.pdf" }),
    ).rejects.toThrow();
  });

  it("permisos: ventas no ve ni registra; administración registra pero no anula", async () => {
    await expect(egreso(ventas, { categoria: "combustible", monto: 1000 })).rejects.toThrow();
    expect(await rpc(ventas, (tx) => tx`select id from egresos`)).toHaveLength(0);
    const id = await egreso(administracion, { categoria: "combustible", monto: 1000 });
    await expect(
      rpc(administracion, (tx) => tx`select public.anular_egreso(${id}, ${"Cargado dos veces"})`),
    ).rejects.toThrow();
    await rpc(duenio, (tx) => tx`select public.anular_egreso(${id}, ${"Cargado dos veces"})`);
    const [f] = await sql`select estado, motivo_anulacion from egresos where id = ${id}`;
    expect(f).toMatchObject({ estado: "anulado", motivo_anulacion: "Cargado dos veces" });
    await expect(sql`delete from egresos where id = ${id}`).rejects.toThrow();
    await expect(
      rpc(duenio, (tx) => tx`update egresos set monto = 1 where id = ${id}`),
    ).rejects.toThrow();
  });

  it("deja auditoría", async () => {
    const id = await egreso(duenio, { categoria: "retiro_socio", monto: 100000 });
    const [a] =
      await sql`select count(*)::int as n from auditoria where tabla = 'egresos' and registro_id = ${id}`;
    expect(a!.n).toBeGreaterThan(0);
  });
});

describe("facturas", () => {
  it("guarda la factura de un pedido una sola vez y valida el número", async () => {
    const id = await factura(duenio, {
      numero: "001-001-0000123",
      cliente_id: cliente,
      pedido_id: pedido,
      monto: 10000,
      pdf: `facturas/${randomUUID()}.pdf`,
    });
    const [f] = await sql`select numero, con_nombre, estado from facturas where id = ${id}`;
    expect(f).toMatchObject({ numero: "001-001-0000123", con_nombre: true, estado: "vigente" });
    await expect(
      factura(duenio, {
        numero: "001-001-0000124",
        cliente_id: cliente,
        pedido_id: pedido,
        monto: 10000,
      }),
    ).rejects.toThrow(/ya tiene una factura/);
    await expect(
      factura(duenio, { numero: "001-001-0000123", cliente_id: cliente, monto: 10000 }),
    ).rejects.toThrow(/número de factura ya está cargado/);
    await expect(
      factura(duenio, { numero: "123", cliente_id: cliente, monto: 10000 }),
    ).rejects.toThrow();
  });

  it("el pedido tiene que ser del mismo cliente", async () => {
    await expect(
      factura(duenio, {
        numero: "001-001-0000200",
        cliente_id: otroCliente,
        pedido_id: pedido,
        monto: 1,
      }),
    ).rejects.toThrow(/otro cliente/);
  });

  it("anulada con motivo libera el pedido pero no el número", async () => {
    const [f] = await sql`select id from facturas where numero = '001-001-0000123'`;
    await rpc(duenio, (tx) => tx`select public.anular_factura(${f!.id}, ${"Error en el RUC"})`);
    await factura(duenio, {
      numero: "001-001-0000125",
      cliente_id: cliente,
      pedido_id: pedido,
      monto: 10000,
    });
    await expect(
      factura(duenio, { numero: "001-001-0000123", cliente_id: cliente, monto: 10000 }),
    ).rejects.toThrow(/ya está cargado/);
  });

  it("e-Kuatia'i: guarda CDC y receptor una sola vez y anota el archivo de Drive", async () => {
    const cdc = "0".repeat(43) + "1";
    const id = await factura(duenio, {
      numero: "001-001-0000400",
      cliente_id: otroCliente,
      monto: 230500,
      cdc,
      receptor: "CLIENTE FICTICIO SA",
    });
    const [f] = await sql`select cdc, receptor, drive_id from facturas where id = ${id}`;
    expect(f).toMatchObject({ cdc, receptor: "CLIENTE FICTICIO SA", drive_id: null });
    await expect(
      factura(duenio, { numero: "001-001-0000401", cliente_id: otroCliente, monto: 1, cdc }),
    ).rejects.toThrow(/ya está guardada/);
    await expect(
      factura(duenio, { numero: "001-001-0000402", cliente_id: otroCliente, monto: 1, cdc: "123" }),
    ).rejects.toThrow();

    await expect(
      rpc(ventas, (tx) => tx`select public.marcar_factura_en_drive(${id}, ${"archivoDrive_123"})`),
    ).rejects.toThrow();
    await rpc(
      duenio,
      (tx) => tx`select public.marcar_factura_en_drive(${id}, ${"archivoDrive_123"})`,
    );
    // Repetir con el mismo archivo no falla; con otro, sí.
    await rpc(
      duenio,
      (tx) => tx`select public.marcar_factura_en_drive(${id}, ${"archivoDrive_123"})`,
    );
    await expect(
      rpc(duenio, (tx) => tx`select public.marcar_factura_en_drive(${id}, ${"otroArchivo_456"})`),
    ).rejects.toThrow(/ya tiene su PDF/);
    await expect(
      rpc(duenio, (tx) => tx`select public.marcar_factura_en_drive(${id}, ${"x"})`),
    ).rejects.toThrow(/no es válido/);
    const [g] = await sql`select drive_id from facturas where id = ${id}`;
    expect(g!.drive_id).toBe("archivoDrive_123");
  });

  it("permisos: ventas no ve facturas; administración las guarda", async () => {
    expect(await rpc(ventas, (tx) => tx`select id from facturas`)).toHaveLength(0);
    await factura(administracion, {
      numero: "001-001-0000300",
      cliente_id: otroCliente,
      monto: 5000,
      con_nombre: false,
    });
    await expect(
      factura(ventas, { numero: "001-001-0000301", cliente_id: otroCliente, monto: 5000 }),
    ).rejects.toThrow();
  });
});

describe("archivos", () => {
  it("cada carpeta según su permiso", async () => {
    const [b] = await sql`select public from storage.buckets where id = 'documentos'`;
    expect(b!.public).toBe(false);
    await rpc(
      administracion,
      (tx) =>
        tx`insert into storage.objects (bucket_id, name) values ('documentos', ${`facturas/${randomUUID()}.pdf`})`,
    );
    await rpc(
      administracion,
      (tx) =>
        tx`insert into storage.objects (bucket_id, name) values ('documentos', ${`egresos/${randomUUID()}.jpg`})`,
    );
    await expect(
      rpc(
        administracion,
        (tx) =>
          tx`insert into storage.objects (bucket_id, name) values ('documentos', ${`facturas/${randomUUID()}.jpg`})`,
      ),
    ).rejects.toThrow();
    await expect(
      rpc(
        ventas,
        (tx) =>
          tx`insert into storage.objects (bucket_id, name) values ('documentos', ${`egresos/${randomUUID()}.jpg`})`,
      ),
    ).rejects.toThrow();
    expect(
      await rpc(
        ventas,
        (tx) => tx`select name from storage.objects where bucket_id = 'documentos'`,
      ),
    ).toHaveLength(0);
    expect(
      await rpc(
        duenio,
        (tx) => tx`select name from storage.objects where bucket_id = 'documentos'`,
      ),
    ).toHaveLength(2);
  });
});
