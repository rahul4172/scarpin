import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { loadDatabaseEnv } from "../lib/env";
import * as schema from "./schema";

export function openDatabase() {
  const { DATABASE_URL, DATABASE_POOL_MAX } = loadDatabaseEnv();
  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: DATABASE_POOL_MAX,
    connectionTimeoutMillis: 1000,
  });
  pool.on("error", (error) => {
    console.error("Database pool error", error);
  });

  return {
    db: drizzle(pool, { schema }),
    ping: async () => {
      const query = { text: "SELECT 1", query_timeout: 1000 };
      await pool.query(query);
    },
    close: () => pool.end(),
  };
}
