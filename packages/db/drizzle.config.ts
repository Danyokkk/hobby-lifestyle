import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile("../../.env");
} catch {
  /* generate works without a database */
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
  schemaFilter: ["hl"],
  migrations: { schema: "hl" },
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
