import { openDatabase } from "../db";
import { runRedisCommand } from "../lib/redis";

let database: ReturnType<typeof openDatabase> | undefined;

export const healthChecks = {
  async database() {
    database ??= openDatabase();
    await database.ping();
  },
  async redis() {
    await runRedisCommand((client) => client.ping());
  },
};

export async function probe(check: () => Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve()
        .then(check)
        .then(
          () => "up" as const,
          () => "down" as const,
        ),
      new Promise<"down">((resolve) => {
        timer = setTimeout(() => resolve("down"), 1500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
