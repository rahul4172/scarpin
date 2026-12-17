import { getSystemErrorMap } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import { DatabaseError, Pool } from "pg";
import { loadDatabaseEnv } from "../lib/env";
import { log } from "../lib/logger";
import * as schema from "./schema";

const systemErrorCodes = new Set(
  Array.from(getSystemErrorMap().values(), ([code]) => code),
);
systemErrorCodes.add("ENOTFOUND");

export function openDatabase() {
  const { DATABASE_URL, DATABASE_POOL_MAX } = loadDatabaseEnv();
  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: DATABASE_POOL_MAX,
    connectionTimeoutMillis: 1000,
  });

  pool.on("error", (error) => {
    const code = "code" in error ? error.code : undefined;
    const isSafeCode =
      typeof code === "string" &&
      (error instanceof DatabaseError
        ? /^[A-Z0-9]{5}$/.test(code)
        : systemErrorCodes.has(code));
    log("error", "database.pool_error", isSafeCode ? { code } : {});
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

let database: ReturnType<typeof openDatabase> | undefined;

export function getDatabase() {
  database ??= openDatabase();
  return database;
}
