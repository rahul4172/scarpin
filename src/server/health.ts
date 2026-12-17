import { openDatabase } from "../db";
import { getRedis } from "../lib/redis";

let database: ReturnType<typeof openDatabase> | undefined;

export const healthChecks = {
  async database() {
    database ??= openDatabase();
    await database.ping();
  },
  async redis() {
    const client = await getRedis();
    await client.withAbortSignal(AbortSignal.timeout(1000)).ping();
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
