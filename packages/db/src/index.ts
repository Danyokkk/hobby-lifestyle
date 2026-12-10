import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@hobby/config/env";
import * as schema from "./schema";

export * from "./schema";
export { schema };
export type DB = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __hobbyDb?: DB; __hobbySql?: postgres.Sql };

/** One connection pool per process (kept across hot reloads in development). */
export function db(): DB {
  if (globalForDb.__hobbyDb) return globalForDb.__hobbyDb;
  const e = env();
  const client = postgres(e.DATABASE_URL, {
    max: e.DATABASE_POOL_SIZE,
    prepare: false, // works behind Supabase's pooler in any mode
    idle_timeout: 30,
    connect_timeout: 15,
    onnotice: () => {},
  });
  globalForDb.__hobbySql = client;
  globalForDb.__hobbyDb = drizzle(client, { schema, casing: "snake_case" });
  return globalForDb.__hobbyDb;
}

export function newId(prefix = ""): string {
  const raw = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  return prefix ? `${prefix}_${raw}` : raw;
}
