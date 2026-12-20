import path from "node:path";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * One Drizzle client for the app:
 * - `DATABASE_URL` set -> postgres-js
 * - unset -> file-backed PGlite at ./.pglite (no Docker), migrated automatically on first use
 */

/** Typed as the PGlite flavour; postgres-js exposes the same query-builder surface. */
export type Db = ReturnType<typeof drizzlePglite<typeof schema>>;

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");
const pgliteDir = () => process.env.PGLITE_DIR ?? path.join(process.cwd(), ".pglite");

const globalForDb = globalThis as unknown as { __driveguruDb?: Promise<Db> };

async function create(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    return drizzlePostgres(postgres(url, { prepare: false }), { schema }) as unknown as Db;
  }
  const db = drizzlePglite(new PGlite(pgliteDir(), { extensions: { btree_gist } }), { schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}

/** Shared across hot reloads in dev so PGlite only opens its data dir once. */
export function getDb(): Promise<Db> {
  globalForDb.__driveguruDb ??= create();
  return globalForDb.__driveguruDb;
}

/** Apply migrations to whichever database `getDb()` would use. Used by `db:migrate`. */
export async function migrateDb(): Promise<{ target: string }> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url, { prepare: false, max: 1 });
    try {
      await migratePostgres(drizzlePostgres(client), { migrationsFolder: MIGRATIONS_FOLDER });
    } finally {
      await client.end();
    }
    return { target: "postgres" };
  }
  await getDb();
  return { target: pgliteDir() };
}
