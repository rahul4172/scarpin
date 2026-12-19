import { getDatabase } from "../db";
import { runRedisCommand } from "../lib/redis";

export const healthChecks = {
  async database() {
    await getDatabase().ping();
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
