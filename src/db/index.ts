import { getSystemErrorMap } from "node:util";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { DatabaseError, Pool } from "pg";
import { loadDatabaseEnv } from "../lib/env";
import { log } from "../lib/logger";
import * as schema from "./schema";

const systemErrorCodes = new Set(
  Array.from(getSystemErrorMap().values(), ([code]) => code),
);
systemErrorCodes.add("ENOTFOUND");

type Database = NodePgDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export function openDatabase(
  { DATABASE_URL, DATABASE_POOL_MAX } = loadDatabaseEnv(),
) {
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

  async function transactionWithSignal<T>(
    signal: AbortSignal,
    operation: (tx: Transaction) => Promise<T>,
  ) {
    signal.throwIfAborted();
    const client = await pool.connect();
    let discarded = false;
    const discard = () => {
      if (discarded) return;
      discarded = true;
      // Disconnect an active query and leave the server to roll back its transaction.
      client.release(true);
    };
    signal.addEventListener("abort", discard, { once: true });
    client.on("error", discard);

    try {
      signal.throwIfAborted();
      return await drizzle(client, { schema }).transaction(operation);
    } finally {
      signal.removeEventListener("abort", discard);
      client.removeListener("error", discard);
      if (!discarded) client.release();
    }
  }

  return {
    db: drizzle(pool, { schema }),
    transactionWithSignal,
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
