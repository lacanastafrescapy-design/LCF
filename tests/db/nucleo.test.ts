import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { comoUsuario, crearBaseDePrueba, crearUsuario, type Sql } from "./base-de-prueba";

let sql: Sql;
let borrar: () => Promise<void>;
let duenio: string;
let ventas: string;
let administracion: string;

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  sql = base.sql;
  borrar = base.borrar;
  const [cuenta] = await sql<
    { id: string }[]
  >`insert into auth.users (email) values ('duenio@prueba.test') returning id`;
  duenio = cuenta!.id;
  await sql`select lcf.crear_primer_duenio(${duenio}, 'Duenio@Prueba.test', 'Dueño de prueba')`;
  ventas = await crearUsuario(sql, "ventas");
  administracion = await crearUsuario(sql, "administracion");
});

afterAll(async () => {
  await borrar?.();
});

describe("fecha de inicio de operaciones", () => {
  it("es el 01/12/2026", async () => {
    const [fila] = await sql`select lcf.fecha_inicio()::text as inicio`;
    expect(fila!.inicio).toBe("2026-12-01");
  });

  it("no se puede cambiar ni borrar", async () => {
    await expect(
      sql`update configuracion set valor = '"2026-01-01"' where clave = 'fecha_inicio_operaciones'`,
    ).rejects.toThrow(/no se puede modificar/);
    await expect(
      sql`delete from configuracion where clave = 'fecha_inicio_operaciones'`,
    ).rejects.toThrow(/no se puede modificar/);
  });

  it("rechaza operaciones con fecha anterior al inicio", async () => {
    await sql`create table prueba_operaciones (id serial primary key, fecha date)`;
    await sql`create trigger t before insert or update on prueba_operaciones
              for each row execute function lcf.exigir_fecha_operacion()`;
    await expect(sql`insert into prueba_operaciones (fecha) values ('2026-11-30')`).rejects.toThrow(
      /30\/11\/2026 es anterior al inicio de operaciones \(01\/12\/2026\)/,
    );
    await expect(sql`insert into prueba_operaciones (fecha) values (null)`).rejects.toThrow(
      /obligatoria/,
    );
    await sql`insert into prueba_operaciones (fecha) values ('2026-12-01')`;
    await sql`drop table prueba_operaciones`;
  });
});

describe("primer dueño", () => {
  it("guarda el email en minúsculas", async () => {
    const [fila] = await sql`select email, rol from usuarios where id = ${duenio}`;
    expect(fila).toMatchObject({ email: "duenio@prueba.test", rol: "duenio" });
  });

  it("solo se puede crear una vez", async () => {
    const [cuenta] = await sql<
      { id: string }[]
    >`insert into auth.users (email) values ('otro@prueba.test') returning id`;
    await expect(
      sql`select lcf.crear_primer_duenio(${cuenta!.id}, 'otro@prueba.test', 'Otro')`,
    ).rejects.toThrow(/solo se crea una vez/);
  });

  it("no la puede ejecutar un usuario de la aplicación", async () => {
    await expect(
      comoUsuario(
        sql,
        duenio,
        (tx) => tx`select lcf.crear_primer_duenio(${randomUUID()}, 'x@y.z', 'X')`,
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("permisos y RLS", () => {
  it("un visitante sin sesión no ve nada", async () => {
    await expect(comoUsuario(sql, null, (tx) => tx`select * from configuracion`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(comoUsuario(sql, null, (tx) => tx`select * from usuarios`)).rejects.toThrow(
      /permission denied/,
    );
  });

  it("una cuenta sin perfil en usuarios no ve datos", async () => {
    const [cuenta] = await sql<
      { id: string }[]
    >`insert into auth.users (email) values ('sinperfil@prueba.test') returning id`;
    const filas = await comoUsuario(sql, cuenta!.id, (tx) => tx`select * from configuracion`);
    expect(filas).toHaveLength(0);
    const roles = await comoUsuario(sql, cuenta!.id, (tx) => tx`select * from roles`);
    expect(roles).toHaveLength(0);
  });

  it("el dueño ve la configuración y la auditoría", async () => {
    const config = await comoUsuario(sql, duenio, (tx) => tx`select clave from configuracion`);
    expect(config.map((f) => f.clave)).toContain("fecha_inicio_operaciones");
    const auditoria = await comoUsuario(sql, duenio, (tx) => tx`select id from auditoria`);
    expect(auditoria.length).toBeGreaterThan(0);
  });

  it("ventas no ve la auditoría ni la configuración, y solo ve su propio usuario", async () => {
    expect(await comoUsuario(sql, ventas, (tx) => tx`select id from auditoria`)).toHaveLength(0);
    expect(
      await comoUsuario(sql, ventas, (tx) => tx`select clave from configuracion`),
    ).toHaveLength(0);
    const usuarios = await comoUsuario(sql, ventas, (tx) => tx`select id from usuarios`);
    expect(usuarios.map((u) => u.id)).toEqual([ventas]);
  });

  it("ventas no puede cambiarse el rol a sí mismo", async () => {
    const cambiadas = await comoUsuario(
      sql,
      ventas,
      (tx) => tx`update usuarios set rol = 'duenio' where id = ${ventas} returning id`,
    );
    expect(cambiadas).toHaveLength(0);
    const [fila] = await sql`select rol from usuarios where id = ${ventas}`;
    expect(fila!.rol).toBe("ventas");
  });

  it("administración ve usuarios pero no puede gestionarlos", async () => {
    const usuarios = await comoUsuario(sql, administracion, (tx) => tx`select id from usuarios`);
    expect(usuarios.length).toBeGreaterThanOrEqual(3);
    const cambiadas = await comoUsuario(
      sql,
      administracion,
      (tx) => tx`update usuarios set activo = false where id = ${ventas} returning id`,
    );
    expect(cambiadas).toHaveLength(0);
  });

  it("nadie lee las secuencias directamente", async () => {
    await expect(comoUsuario(sql, duenio, (tx) => tx`select * from secuencias`)).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("usuarios", () => {
  it("no se pueden borrar", async () => {
    await expect(sql`delete from usuarios where id = ${ventas}`).rejects.toThrow(
      /no admite delete/,
    );
  });

  it("siempre queda al menos un dueño activo", async () => {
    await expect(
      comoUsuario(sql, duenio, (tx) => tx`update usuarios set activo = false where id = ${duenio}`),
    ).rejects.toThrow(/al menos un usuario Dueño activo/);
    await expect(
      comoUsuario(sql, duenio, (tx) => tx`update usuarios set rol = 'ventas' where id = ${duenio}`),
    ).rejects.toThrow(/al menos un usuario Dueño activo/);
  });

  it("el dueño puede desactivar a otro usuario y queda registrado quién lo hizo", async () => {
    const otro = await crearUsuario(sql, "reparto");
    await comoUsuario(
      sql,
      duenio,
      (tx) => tx`update usuarios set activo = false where id = ${otro}`,
    );
    const [fila] = await sql`select activo, actualizado_por from usuarios where id = ${otro}`;
    expect(fila).toMatchObject({ activo: false, actualizado_por: duenio });
  });

  it("un usuario desactivado pierde el acceso", async () => {
    const otro = await crearUsuario(sql, "administracion");
    await sql`update usuarios set activo = false where id = ${otro}`;
    expect(await comoUsuario(sql, otro, (tx) => tx`select id from auditoria`)).toHaveLength(0);
  });
});

describe("auditoría", () => {
  it("registra quién cambió qué, con el antes y el después", async () => {
    const otro = await crearUsuario(sql, "ventas");
    await comoUsuario(
      sql,
      duenio,
      (tx) => tx`update usuarios set nombre = 'Nombre nuevo' where id = ${otro}`,
    );
    const [registro] = await sql`
      select usuario_id, accion, cambios, antes ->> 'nombre' as antes_nombre
        from auditoria
       where tabla = 'usuarios' and registro_id = ${otro} and accion = 'UPDATE'
       order by id desc limit 1`;
    expect(registro).toMatchObject({
      usuario_id: duenio,
      accion: "UPDATE",
      antes_nombre: "Usuario ventas",
      cambios: { nombre: "Nombre nuevo" },
    });
  });

  it("no registra actualizaciones que no cambian nada", async () => {
    const [antes] = await sql`select count(*)::int as n from auditoria`;
    await sql`update usuarios set nombre = nombre where id = ${ventas}`;
    const [despues] = await sql`select count(*)::int as n from auditoria`;
    expect(despues!.n).toBe(antes!.n);
  });

  it("es inmutable, incluso para el administrador de la base", async () => {
    await expect(sql`update auditoria set accion = 'INSERT'`).rejects.toThrow(/no admite update/);
    await expect(sql`delete from auditoria`).rejects.toThrow(/no admite delete/);
    await expect(sql`truncate auditoria`).rejects.toThrow(/no admite truncate/);
  });
});

describe("numeración de documentos", () => {
  it("entrega números correlativos sin repetir", async () => {
    await sql`insert into secuencias (tipo, prefijo) values ('pedido', 'PED')`;
    const numeros = await Promise.all(
      [1, 2, 3].map(() =>
        comoUsuario(sql, ventas, (tx) => tx`select lcf.siguiente_numero('pedido') as n`),
      ),
    );
    expect(numeros.map((f) => f[0]!.n).sort()).toEqual(["PED-000001", "PED-000002", "PED-000003"]);
  });

  it("si la operación falla, el número no se pierde", async () => {
    await expect(
      sql.begin(async (tx) => {
        await tx`select lcf.siguiente_numero('pedido')`;
        throw new Error("falla simulada");
      }),
    ).rejects.toThrow("falla simulada");
    const [fila] = await sql`select lcf.siguiente_numero('pedido') as n`;
    expect(fila!.n).toBe("PED-000004");
  });

  it("avisa si el tipo de documento no existe", async () => {
    await expect(sql`select lcf.siguiente_numero('inexistente')`).rejects.toThrow(
      /No existe la secuencia/,
    );
  });
});

describe("idempotencia", () => {
  it("la misma clave no se puede usar dos veces", async () => {
    const clave = randomUUID();
    await comoUsuario(
      sql,
      ventas,
      (tx) => tx`insert into claves_idempotencia (clave, operacion) values (${clave}, 'prueba')`,
    );
    await expect(
      comoUsuario(
        sql,
        ventas,
        (tx) => tx`insert into claves_idempotencia (clave, operacion) values (${clave}, 'prueba')`,
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it("no se puede registrar una clave a nombre de otro usuario", async () => {
    await expect(
      comoUsuario(
        sql,
        ventas,
        (tx) =>
          tx`insert into claves_idempotencia (clave, usuario_id, operacion) values (${randomUUID()}, ${duenio}, 'prueba')`,
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
