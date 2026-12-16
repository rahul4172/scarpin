import { defineConfig } from "drizzle-kit";
import { loadDatabaseEnv } from "./src/lib/env";

const { DATABASE_URL } = loadDatabaseEnv();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dbCredentials: { url: DATABASE_URL },
  strict: true,
});
