import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

const RAIZ = path.resolve(import.meta.dirname, "../..");
const URL_ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:54329/postgres";

export type Sql = postgres.Sql;

/**
 * Crea una base vacía, le aplica la imitación de Supabase y todas las migraciones en orden.
 * Devuelve la conexión y una función para borrarla al terminar.
 */
export async function crearBaseDePrueba() {
  const nombre = `lcf_prueba_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const admin = postgres(URL_ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${nombre}`);

  const url = new URL(URL_ADMIN);
  url.pathname = `/${nombre}`;
  const sql = postgres(url.toString(), { max: 1, onnotice: () => {} });

  try {
    // La imitación crea roles de clúster: pueden existir de una corrida anterior.
    const stub = readFileSync(path.join(RAIZ, "tests/db/supabase-stub.sql"), "utf8");
    const roles =
      await sql`select rolname from pg_roles where rolname in ('anon','authenticated','service_role')`;
    const stubSinRoles = roles.length === 3 ? stub.replace(/^create role .*$/gm, "") : stub;
    await sql.unsafe(stubSinRoles);

    const carpeta = path.join(RAIZ, "supabase/migrations");
    for (const archivo of readdirSync(carpeta)
      .filter((a) => a.endsWith(".sql"))
      .sort()) {
      await sql.unsafe(readFileSync(path.join(carpeta, archivo), "utf8"));
    }
  } catch (error) {
    await sql.end();
    await admin.unsafe(`drop database if exists ${nombre}`);
    await admin.end();
    throw error;
  }

  return {
    sql,
    async borrar() {
      await sql.end();
      await admin.unsafe(`drop database if exists ${nombre} with (force)`);
      await admin.end();
    },
  };
}

/** Ejecuta `fn` como un usuario autenticado de Supabase (rol authenticated + JWT). */
export async function comoUsuario<T>(
  sql: Sql,
  usuarioId: string | null,
  fn: (tx: postgres.TransactionSql) => Promise<T>,
): Promise<T> {
  return (await sql.begin(async (tx) => {
    const claims = JSON.stringify(usuarioId ? { sub: usuarioId, role: "authenticated" } : {});
    await tx`select set_config('request.jwt.claims', ${claims}, true)`;
    await tx.unsafe(`set local role ${usuarioId ? "authenticated" : "anon"}`);
    return fn(tx);
  })) as T;
}

/** Crea una cuenta en auth.users y su perfil en usuarios con el rol indicado. */
export async function crearUsuario(sql: Sql, rol: string, email = `${randomUUID()}@prueba.test`) {
  const [cuenta] = await sql<
    { id: string }[]
  >`insert into auth.users (email) values (${email}) returning id`;
  const id = cuenta!.id;
  await sql`insert into public.usuarios (id, email, nombre, rol) values (${id}, ${email}, ${"Usuario " + rol}, ${rol})`;
  return id;
}
