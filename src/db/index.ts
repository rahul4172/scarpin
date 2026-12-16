import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { loadDatabaseEnv } from "../lib/env";
import * as schema from "./schema";

export function openDatabase() {
  const { DATABASE_URL, DATABASE_POOL_MAX } = loadDatabaseEnv();
  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: DATABASE_POOL_MAX,
  });
  pool.on("error", (error) => {
    console.error("Database pool error", error);
  });

  return {
    db: drizzle(pool, { schema }),
    close: () => pool.end(),
  };
}
