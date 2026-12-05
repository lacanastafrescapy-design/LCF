import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let socio: string;
let ventas: string;
let administracion: string;
let reparto: string;

// Datos ficticios y evidentes (regla del proyecto).
const datos = (extra: Record<string, unknown> = {}) => ({
  nombre: "Cliente de Prueba",
  telefono: "595981000000",
  ...extra,
});

async function crear(usuario: string, clave = randomUUID(), extra = {}) {
  return comoUsuario(sql, usuario, async (tx) => {
    const [fila] = await tx<{ id: string }[]>`
      select public.crear_cliente(${clave}, ${tx.json(datos(extra))}) as id`;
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
  reparto = await crearUsuario(sql, "reparto");
});

afterAll(async () => {
  await borrar?.();
});

describe("rol socio", () => {
  it("tiene los mismos permisos que el dueño", async () => {
    const filas = await sql`
      select permiso from permisos_rol where rol = 'duenio'
      except
      select permiso from permisos_rol where rol = 'socio'`;
    expect(filas).toHaveLength(0);
  });
});

describe("alta de clientes", () => {
  it("numera CLI-0001, CLI-0002…", async () => {
    const a = await crear(duenio);
    const b = await crear(socio);
    const filas = await sql`select numero from clientes where id in (${a}, ${b}) order by numero`;
    expect(filas.map((f) => f.numero)).toEqual(["CLI-0001", "CLI-0002"]);
  });

  it("la misma clave no crea dos clientes", async () => {
    const clave = randomUUID();
    const antes = await sql`select count(*)::int as n from clientes`;
    const primero = await crear(ventas, clave);
    const segundo = await crear(ventas, clave);
    const despues = await sql`select count(*)::int as n from clientes`;
    expect(segundo).toBe(primero);
    expect(despues[0]!.n).toBe(antes[0]!.n + 1);
  });

  it("valida teléfono, documento y factura", async () => {
    await expect(crear(duenio, randomUUID(), { telefono: "0981123456" })).rejects.toThrow(
      /clientes_telefono_check/,
    );
    await expect(crear(duenio, randomUUID(), { documento: "abc" })).rejects.toThrow(
      /clientes_documento_check/,
    );
    await expect(crear(duenio, randomUUID(), { requiere_factura: true })).rejects.toThrow(
      /clientes_factura_con_documento/,
    );
  });

  it("administración y reparto no pueden dar de alta", async () => {
    await expect(crear(administracion)).rejects.toThrow(/permiso para dar de alta/);
    await expect(crear(reparto)).rejects.toThrow(/permiso para dar de alta/);
  });

  it("no se puede saltear la función con un INSERT directo", async () => {
    await expect(
      comoUsuario(
        sql,
        duenio,
        (tx) =>
          tx`insert into clientes (numero, nombre, creado_por) values ('CLI-9999', 'Falso', ${ventas})`,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("el creador es quien llama y no se repite el RUC", async () => {
    const id = await crear(ventas, randomUUID(), { documento: "80012345-6" });
    const [fila] = await sql`select creado_por from clientes where id = ${id}`;
    expect(fila!.creado_por).toBe(ventas);
    await expect(crear(ventas, randomUUID(), { documento: "80012345-6" })).rejects.toThrow(
      /clientes_documento_unico/,
    );
  });

  it("la clave de otro usuario no devuelve su cliente", async () => {
    const clave = randomUUID();
    const deVentas = await crear(ventas, clave);
    const deDuenio = await crear(duenio, clave).catch((e: Error) => e);
    expect(deDuenio).not.toBe(deVentas);
  });

  it("un usuario sin sesión no ve ni crea nada", async () => {
    await expect(comoUsuario(sql, null, (tx) => tx`select count(*) from clientes`)).rejects.toThrow(
      /permission denied/,
    );
  });

  it("reparto puede ver clientes", async () => {
    const filas = await comoUsuario(sql, reparto, (tx) => tx`select id from clientes`);
    expect(filas.length).toBeGreaterThan(0);
  });
});

describe("edición y baja", () => {
  it("ventas edita pero no desactiva", async () => {
    const id = await crear(ventas);
    await comoUsuario(
      sql,
      ventas,
      (tx) => tx`update clientes set zona = 'Zona Test' where id = ${id}`,
    );
    await expect(
      comoUsuario(
        sql,
        ventas,
        (tx) => tx`update clientes set activo = false, motivo_baja = 'prueba' where id = ${id}`,
      ),
    ).rejects.toThrow(/desactivar o reactivar/);
  });

  it("sin permiso de baja no se cambia el motivo", async () => {
    const id = await crear(duenio);
    await comoUsuario(
      sql,
      duenio,
      (tx) => tx`update clientes set activo = false, motivo_baja = 'Motivo real' where id = ${id}`,
    );
    await expect(
      comoUsuario(
        sql,
        ventas,
        (tx) => tx`update clientes set motivo_baja = 'Otro' where id = ${id}`,
      ),
    ).rejects.toThrow(/motivo de baja/);
  });

  it("desactivar exige motivo y registra quién", async () => {
    const id = await crear(duenio);
    await expect(
      comoUsuario(sql, duenio, (tx) => tx`update clientes set activo = false where id = ${id}`),
    ).rejects.toThrow(/clientes_baja_con_motivo/);
    await comoUsuario(
      sql,
      duenio,
      (tx) =>
        tx`update clientes set activo = false, motivo_baja = 'Cerró el local' where id = ${id}`,
    );
    const [fila] = await sql`select activo, dado_de_baja_por from clientes where id = ${id}`;
    expect(fila).toMatchObject({ activo: false, dado_de_baja_por: duenio });

    await comoUsuario(sql, duenio, (tx) => tx`update clientes set activo = true where id = ${id}`);
    const [otra] = await sql`select motivo_baja, dado_de_baja_por from clientes where id = ${id}`;
    expect(otra).toMatchObject({ motivo_baja: null, dado_de_baja_por: null });
  });

  it("no se puede cambiar el número", async () => {
    const id = await crear(duenio);
    await expect(
      comoUsuario(
        sql,
        duenio,
        (tx) => tx`update clientes set numero = 'CLI-9999' where id = ${id}`,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("no se puede borrar", async () => {
    const id = await crear(duenio);
    await expect(sql`delete from clientes where id = ${id}`).rejects.toThrow(/no admite delete/);
    await expect(
      comoUsuario(sql, duenio, (tx) => tx`delete from clientes where id = ${id}`),
    ).rejects.toThrow(/permission denied/);
  });

  it("cada cambio queda en la auditoría con su autor", async () => {
    const id = await crear(socio);
    await comoUsuario(
      sql,
      socio,
      (tx) => tx`update clientes set notas = 'Prefiere la mañana' where id = ${id}`,
    );
    const filas = await sql`
      select accion, usuario_id, cambios from auditoria
       where tabla = 'clientes' and registro_id = ${id} order by id`;
    expect(filas.map((f) => f.accion)).toEqual(["INSERT", "UPDATE"]);
    expect(filas[1]).toMatchObject({ usuario_id: socio, cambios: { notas: "Prefiere la mañana" } });
  });
});

describe("días de pedido y presupuesto fijo", () => {
  it("se guardan al crear y se pueden editar", async () => {
    const id = await crear(duenio, randomUUID(), {
      telefono: "595981000111",
      dias_pedido: [3, 1],
      presupuesto_fijo: 200000,
    });
    const [c] = await sql`select dias_pedido, presupuesto_fijo from clientes where id = ${id}`;
    expect(c).toMatchObject({ dias_pedido: [1, 3], presupuesto_fijo: "200000" });
    await comoUsuario(
      sql,
      duenio,
      (tx) =>
        tx`update public.clientes set dias_pedido = '{5}', presupuesto_fijo = null where id = ${id}`,
    );
    const [d] = await sql`select dias_pedido, presupuesto_fijo from clientes where id = ${id}`;
    expect(d).toMatchObject({ dias_pedido: [5], presupuesto_fijo: null });
  });

  it("rechaza días inválidos y presupuesto cero", async () => {
    await expect(
      crear(duenio, randomUUID(), { telefono: "595981000112", dias_pedido: [8] }),
    ).rejects.toThrow();
    await expect(
      crear(duenio, randomUUID(), { telefono: "595981000113", presupuesto_fijo: 0 }),
    ).rejects.toThrow();
  });
});
