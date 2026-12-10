import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema.ts";

export { schema };

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

export interface Database {
  db: Db;
  close(): Promise<void>;
}

/**
 * Cu `DATABASE_URL` ne legăm la un Postgres obișnuit (pe server). Fără el, folosim PGlite:
 * tot Postgres, dar rulat în Node, cu datele într-un dosar local; `memory` = doar în memorie (teste).
 * Migrațiile rulează la pornire.
 */
export async function openDatabase(opts: { url?: string; dataDir?: string | "memory" } = {}): Promise<Database> {
  if (opts.url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({ connectionString: opts.url });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    return { db: db as unknown as Db, close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  // pg_trgm: indexul de căutare din catalog (migrația 0005). Pe Postgres e o extensie standard.
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = opts.dataDir ?? "data/pglite";
  if (dir !== "memory") mkdirSync(dir, { recursive: true });
  const client = new PGlite({ dataDir: dir === "memory" ? undefined : dir, extensions: { pg_trgm } });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return { db: db as unknown as Db, close: () => client.close() };
}
