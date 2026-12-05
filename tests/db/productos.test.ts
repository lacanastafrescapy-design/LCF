import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let socio: string;
let ventas: string;
let administracion: string;
let contador = 0;

// Nombres ficticios y evidentes; cada alta usa uno distinto.
async function crear(usuario: string, clave = randomUUID(), extra: Record<string, unknown> = {}) {
  contador += 1;
  const datos = { nombre: `Producto de Prueba ${contador}`, unidad: "kg", precio: 10000, ...extra };
  return comoUsuario(sql, usuario, async (tx) => {
    const [fila] = await tx<{ id: string }[]>`
      select public.crear_producto(${clave}, ${tx.json(datos)}) as id`;
    return fila!.id;
  });
}

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  sql = base.sql;
  borrar = base.borrar;
  duenio = await crearUsuario(sql, "duenio");
  socio = await crearUsuario(sql, "socio");
  ventas = await crearUsuario(sql, "ventas");
  administracion = await crearUsuario(sql, "administracion");
});

afterAll(async () => {
  await borrar?.();
});

describe("productos", () => {
  it("numera PRD-0001 y guarda el primer precio en el historial", async () => {
    const id = await crear(duenio, randomUUID(), { precio: 15000 });
    const [p] = await sql`select numero from productos where id = ${id}`;
    expect(p!.numero).toBe("PRD-0001");
    const h =
      await sql`select precio_anterior, precio_nuevo from precios_producto where producto_id = ${id}`;
    expect(h).toEqual([{ precio_anterior: null, precio_nuevo: "15000" }]);
  });

  it("la misma clave no crea dos productos", async () => {
    const clave = randomUUID();
    expect(await crear(socio, clave)).toBe(await crear(socio, clave));
  });

  it("no repite nombre y unidad", async () => {
    await crear(duenio, randomUUID(), { nombre: "Tomate Prueba", unidad: "kg" });
    await expect(
      crear(duenio, randomUUID(), { nombre: " tomate prueba ", unidad: "kg" }),
    ).rejects.toThrow(/productos_nombre_unidad_unico/);
    await crear(duenio, randomUUID(), { nombre: "Tomate Prueba", unidad: "caja" });
  });

  it("no acepta precios negativos ni con decimales", async () => {
    await expect(crear(duenio, randomUUID(), { precio: -1 })).rejects.toThrow(/precio_check/);
    await expect(crear(duenio, randomUUID(), { precio: 1.5 })).rejects.toThrow(
      /invalid input syntax/,
    );
  });

  it("ventas no da de alta ni cambia precios", async () => {
    await expect(crear(ventas)).rejects.toThrow(/permiso para dar de alta/);
    const id = await crear(duenio);
    // RLS no le muestra la fila para modificar: el precio queda igual.
    await comoUsuario(sql, ventas, (tx) => tx`update productos set precio = 1 where id = ${id}`);
    const [p] = await sql`select precio from productos where id = ${id}`;
    expect(p!.precio).toBe("10000");
  });

  it("administración cambia precios y queda el historial con su autor", async () => {
    const id = await crear(duenio, randomUUID(), { precio: 8000 });
    await comoUsuario(
      sql,
      administracion,
      (tx) => tx`update productos set precio = 8500 where id = ${id}`,
    );
    await comoUsuario(
      sql,
      administracion,
      (tx) => tx`update productos set notas = 'Sin cambio de precio' where id = ${id}`,
    );
    const h = await sql`
      select precio_anterior, precio_nuevo, cambiado_por from precios_producto
       where producto_id = ${id} order by id`;
    expect(h).toHaveLength(2);
    expect(h[1]).toMatchObject({
      precio_anterior: "8000",
      precio_nuevo: "8500",
      cambiado_por: administracion,
    });
  });

  it("administración no da de baja", async () => {
    const id = await crear(duenio);
    await expect(
      comoUsuario(
        sql,
        administracion,
        (tx) =>
          tx`update productos set activo = false, motivo_baja = 'No se vende' where id = ${id}`,
      ),
    ).rejects.toThrow(/desactivar o reactivar/);
  });

  it("la baja exige motivo y nada se borra", async () => {
    const id = await crear(duenio);
    await expect(
      comoUsuario(sql, duenio, (tx) => tx`update productos set activo = false where id = ${id}`),
    ).rejects.toThrow(/productos_baja_con_motivo/);
    await expect(sql`delete from productos where id = ${id}`).rejects.toThrow(/no admite delete/);
    await expect(sql`delete from precios_producto where producto_id = ${id}`).rejects.toThrow(
      /no admite delete/,
    );
    await expect(
      sql`update precios_producto set precio_nuevo = 1 where producto_id = ${id}`,
    ).rejects.toThrow(/no admite update/);
  });

  it("no se puede insertar directo ni falsear el historial", async () => {
    await expect(
      comoUsuario(
        sql,
        duenio,
        (tx) => tx`insert into productos (nombre, precio) values ('Falso', 1)`,
      ),
    ).rejects.toThrow(/permission denied/);
    const id = await crear(duenio);
    await expect(
      comoUsuario(
        sql,
        duenio,
        (tx) => tx`insert into precios_producto (producto_id, precio_nuevo) values (${id}, 1)`,
      ),
    ).rejects.toThrow(/permission denied/);
  });
});
