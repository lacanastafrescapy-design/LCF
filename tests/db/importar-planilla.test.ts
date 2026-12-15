import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let ventas: string;
let HOY: string;

/** Datos ficticios con la forma del archivo que arma la planilla. */
function archivo(hoy: string) {
  return {
    proveedores: [{ clave: "juanca", nombre: "Proveedor Ficticio" }],
    clientes: [
      {
        clave: "cliente-a",
        nombre: "Cliente Importado A",
        tipo: "empresa",
        telefono: "595981000111",
        documento: "80000001-1",
        razon_social: "Empresa Ficticia SA",
        dias_pedido: [1, 3],
        presupuesto_fijo: 150000,
        entregas_por_ciclo: 8,
        activo: true,
      },
      { clave: "cliente-b", nombre: "Cliente Importado B", tipo: "particular", activo: false },
    ],
    productos: [
      {
        clave: "banana|unidad",
        nombre: "Banana Ficticia",
        unidad: "unidad",
        precio: 1200,
        categoria: "frutas",
      },
      {
        clave: "papa|kg",
        nombre: "Papa Ficticia",
        unidad: "kg",
        precio: 6000,
        categoria: "verduras",
      },
    ],
    pedidos: [
      {
        clave: "2026-11-30|cliente-a",
        cliente: "cliente-a",
        fecha_entrega: "2026-11-30",
        estado: "entregado",
        cerrado: true,
        renglones: [
          { producto: "banana|unidad", cantidad: 10, precio_unitario: 1200, costo_unitario: 900 },
        ],
      },
      {
        clave: "2026-12-02|cliente-a",
        cliente: "cliente-a",
        fecha_entrega: "2026-12-02",
        estado: "entregado",
        cerrado: true,
        renglones: [
          { producto: "papa|kg", cantidad: 2.5, precio_unitario: 6000 },
          { producto: "banana|unidad", cantidad: 6, precio_unitario: 1200, costo_unitario: 900 },
        ],
      },
      {
        clave: `${hoy}|cliente-b`,
        cliente: "cliente-b",
        fecha_entrega: hoy,
        estado: "confirmado",
        cerrado: false,
        renglones: [{ producto: "papa|kg", cantidad: 1, precio_unitario: 6000 }],
      },
      {
        clave: "2026-12-03|cliente-b",
        cliente: "cliente-b",
        fecha_entrega: "2026-12-03",
        estado: "anulado",
        cerrado: false,
        renglones: [{ producto: "papa|kg", cantidad: 1, precio_unitario: 6000 }],
      },
    ],
    cobros: [
      {
        clave: "2026-12-02|cliente-a",
        cliente: "cliente-a",
        fecha: "2026-12-04",
        monto: 12000,
        medio: "transferencia",
      },
    ],
    egresos: [
      {
        clave: "1",
        fecha: "2026-12-02",
        categoria: "proveedor",
        proveedor: "juanca",
        monto: 50000,
        medio: "efectivo",
        descripcion: "Mercadería",
      },
      {
        clave: "2",
        fecha: "2026-12-02",
        categoria: "combustible",
        monto: 80000,
        medio: "efectivo",
      },
    ],
  };
}

const importar = (usuario: string, datos: unknown, confirmar: boolean) =>
  comoUsuario(sql, usuario, async (tx) => {
    const [f] =
      await tx`select public.importar_planilla(${tx.json(datos as never)}, ${confirmar}) as r`;
    return f!.r as Record<string, number>;
  });

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  sql = base.sql;
  borrar = base.borrar;
  duenio = await crearUsuario(sql, "duenio");
  ventas = await crearUsuario(sql, "ventas");
  const [h] = await sql`select lcf.hoy()::text as hoy`;
  HOY = h!.hoy as string;
});

afterAll(async () => {
  await borrar?.();
});

describe("importar_planilla", () => {
  it("solo la puede usar quien tiene el permiso", async () => {
    await expect(importar(ventas, archivo(HOY), true)).rejects.toThrow(/permiso/);
  });

  it("la vista previa cuenta todo y no guarda nada", async () => {
    await expect(importar(duenio, archivo(HOY), false)).rejects.toThrow(
      /VISTA_PREVIA .*"clientes_nuevos": 2/,
    );
    const [c] = await sql`select count(*)::int as n from public.clientes`;
    expect(c!.n).toBe(0);
  });

  it("importa clientes, productos, pedidos, cobros y gastos", async () => {
    const r = await importar(duenio, archivo(HOY), true);
    expect(r).toMatchObject({
      proveedores_nuevos: 1,
      clientes_nuevos: 2,
      productos_nuevos: 2,
      pedidos_nuevos: 4,
      pedidos_monto: 12000 + 15000 + 7200 + 6000,
      cobros_nuevos: 1,
      egresos_nuevos: 2,
    });

    const [a] = await sql`select * from public.clientes where nombre = 'Cliente Importado A'`;
    expect(a).toMatchObject({ tipo: "empresa", dias_pedido: [1, 3], entregas_por_ciclo: 8 });
    const [b] =
      await sql`select activo, motivo_baja from public.clientes where nombre = 'Cliente Importado B'`;
    expect(b).toMatchObject({ activo: false });

    const pedidos = await sql`
      select p.fecha_entrega::text, p.estado, p.total::int, p.costo::int, p.costo_completo,
             p.cerrado_en is not null as cerrado
        from public.pedidos p order by p.fecha_entrega, p.total`;
    expect(pedidos).toEqual([
      // 30/11 entra el 01/12 (inicio de operaciones).
      {
        fecha_entrega: "2026-12-01",
        estado: "entregado",
        total: 12000,
        costo: 9000,
        costo_completo: true,
        cerrado: true,
      },
      {
        fecha_entrega: "2026-12-02",
        estado: "entregado",
        total: 22200,
        costo: 5400,
        costo_completo: false,
        cerrado: true,
      },
      {
        fecha_entrega: "2026-12-03",
        estado: "anulado",
        total: 6000,
        costo: 0,
        costo_completo: false,
        cerrado: false,
      },
      {
        fecha_entrega: HOY,
        estado: "confirmado",
        total: 6000,
        costo: 0,
        costo_completo: false,
        cerrado: false,
      },
    ]);

    const [saldo] = await comoUsuario(
      sql,
      duenio,
      (tx) =>
        tx`select saldo::int from public.saldos_clientes where nombre = 'Cliente Importado A'`,
    );
    expect(saldo!.saldo).toBe(12000 + 22200 - 12000);

    const [cobro] = await sql`select medio, referencia from public.cobros`;
    expect(cobro).toMatchObject({
      medio: "transferencia",
      referencia: "Planilla 2026-12-02|cliente-a",
    });
  });

  it("importar otra vez no duplica nada", async () => {
    const r = await importar(duenio, archivo(HOY), true);
    expect(r).toMatchObject({
      clientes_nuevos: 0,
      clientes_existentes: 2,
      pedidos_nuevos: 0,
      pedidos_ya_importados: 4,
      cobros_nuevos: 0,
      egresos_nuevos: 0,
    });
    const [p] = await sql`select count(*)::int as n from public.pedidos`;
    expect(p!.n).toBe(4);
  });

  it("reutiliza un cliente que ya estaba cargado con el mismo nombre", async () => {
    const existente = await comoUsuario(sql, duenio, async (tx) => {
      const [f] =
        await tx`select public.crear_cliente(${randomUUID()}, ${tx.json({ nombre: "Ya Estaba" })}) as id`;
      return f!.id as string;
    });
    const r = await importar(
      duenio,
      { clientes: [{ clave: "ya-estaba", nombre: "ya estaba ", activo: true }] },
      true,
    );
    expect(r).toMatchObject({ clientes_nuevos: 0, clientes_existentes: 1 });
    const [f] =
      await sql`select registro_id from public.importados where origen = 'cliente:ya-estaba'`;
    expect(f!.registro_id).toBe(existente);
  });
});
