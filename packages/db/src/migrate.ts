/** Applies the SQL migrations in ./drizzle to DATABASE_URL (schema `hl`). Safe to run on every start. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const here = path.dirname(fileURLToPath(import.meta.url));
for (const file of [path.join(here, "../../../.env"), path.join(here, "../.env")]) {
  try {
    process.loadEnvFile(file);
  } catch {
    /* no .env file there */
  }
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
await migrate(drizzle(sql), {
  migrationsFolder: process.env.MIGRATIONS_DIR ?? path.join(here, "../drizzle"),
  migrationsSchema: "hl",
});
console.log("Database: migrations applied (schema hl).");
await sql.end();
