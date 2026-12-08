import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type postgres from "postgres";
import { claveFija, PRODUCTO_PRESUPUESTO, NOTA_PEDIDO_FIJO } from "@/modules/pedidos/fijos";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

// Lo que hace la acción "Crear pedidos fijos", contra la base real.
let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let empresa: string;
let entrega: string;

const rpc = <T = unknown>(u: string, fn: (tx: postgres.TransactionSql) => Promise<T>) =>
  comoUsuario(sql, u, fn);

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  sql = base.sql;
  borrar = base.borrar;
  duenio = await crearUsuario(sql, "duenio");
  const [h] = await sql`select lcf.hoy()::text as hoy`;
  entrega = h!.hoy as string;
  empresa = await rpc(duenio, async (tx) => {
    const [f] = await tx`select public.crear_cliente(${await claveFija("c", "x")}, ${tx.json({
      nombre: "Empresa Prueba",
      tipo: "empresa",
      presupuesto_fijo: 150000,
    })}) as id`;
    return f!.id as string;
  });
});

afterAll(async () => {
  await borrar?.();
});

describe("pedidos fijos de empresas", () => {
  it("crea el producto de presupuesto (precio 0) y un pedido con el monto de la empresa, sin duplicar", async () => {
    const producto = await rpc(duenio, async (tx) => {
      const [f] =
        await tx`select public.crear_producto(${await claveFija("producto", PRODUCTO_PRESUPUESTO.nombre)}, ${tx.json(PRODUCTO_PRESUPUESTO)}) as id`;
      return f!.id as string;
    });
    const crear = () =>
      rpc(duenio, async (tx) => {
        const [f] =
          await tx`select public.crear_pedido(${await claveFija(empresa, entrega)}, ${tx.json({
            cliente_id: empresa,
            fecha_entrega: entrega,
            envio: 0,
            notas: NOTA_PEDIDO_FIJO,
            renglones: [{ producto_id: producto, cantidad: 1, precio_unitario: 150000 }],
          })}) as id`;
        return f!.id as string;
      });
    const id = await crear();
    expect(await crear()).toBe(id);

    const [p] = await sql`select total, subtotal from public.pedidos where id = ${id}`;
    expect(Number(p!.total)).toBe(150000);
    const [n] =
      await sql`select count(*)::int as n from public.pedidos where cliente_id = ${empresa}`;
    expect(n!.n).toBe(1);
  });
});
