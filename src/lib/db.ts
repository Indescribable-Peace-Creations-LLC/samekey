import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

export type QueryFn = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
};

function pgliteDir(): string | undefined {
  if (process.env.PGLITE_MEMORY === "1") return undefined;
  if (process.env.NODE_ENV === "production" && !process.env.PGLITE_DIR) {
    return undefined;
  }
  return process.env.PGLITE_DIR?.trim() || ".pglite";
}

async function startLocal(): Promise<PGlite> {
  const dir = pgliteDir();
  const db = dir ? new PGlite(dir) : new PGlite();
  try {
    await db.exec(
      "create table if not exists schema_migrations (name text primary key)",
    );
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map(
        (r) => r.name,
      ),
    );
    const files = (await readdir("migrations").catch(() => []))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

async function localDb(): Promise<PGlite> {
  const building =
    process.env.npm_lifecycle_event === "build" ||
    process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building && databaseUrl === "") {
    throw new Error(
      "DATABASE_URL is not set: declare the database in cursor-app.json and publish again",
    );
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return cache.dbLocal;
}

function pool(): pg.Pool {
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  return cache.dbPool;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    return (await pool().query(text, params)).rows as T[];
  }
  return (await (await localDb()).query<T>(text, params)).rows;
}

export async function withTransaction<T>(
  fn: (query: QueryFn) => Promise<T>,
): Promise<T> {
  if (databaseUrl !== "") {
    const client = await pool().connect();
    try {
      await client.query("BEGIN");
      const query: QueryFn = async (text, params = []) =>
        (await client.query(text, params)).rows;
      const result = await fn(query);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  const db = await localDb();
  return db.transaction(async (tx) => {
    const query: QueryFn = async (text, params = []) =>
      (await tx.query(text, params)).rows as never;
    return fn(query);
  });
}

export function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function asNumberRequired(value: unknown): number {
  const n = asNumber(value);
  if (n === null) throw new Error("Expected a numeric database value");
  return n;
}

export function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1 || value === "1";
}
