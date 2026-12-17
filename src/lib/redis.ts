import { createClient } from "redis";
import { loadRuntimeEnv } from "./env";
import { log } from "./logger";

function createRedisConnection() {
  const client = createClient({
    url: loadRuntimeEnv().REDIS_URL,
    disableOfflineQueue: true,
    commandsQueueMaxLength: 1000,
    socket: { connectTimeout: 1000, reconnectStrategy: false },
  });

  client.on("error", () => log("error", "redis.client_error"));

  let pending: Promise<unknown> | undefined;
  return {
    client,
    async connect() {
      if (client.isReady) return;
      pending ??= client.connect().finally(() => {
        pending = undefined;
      });
      await pending;
    },
  };
}

type Client = ReturnType<typeof createRedisConnection>["client"];
let sharedConnection: ReturnType<typeof createRedisConnection> | undefined;
const commandTimeoutMs = 1200;

export async function runRedisCommand<T>(
  command: (client: Client, expiresAt: number) => Promise<T>,
) {
  const expiresAt = Date.now() + commandTimeoutMs;
  sharedConnection ??= createRedisConnection();
  const connection = sharedConnection;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      connection.connect().then(() => {
        if (Date.now() >= expiresAt) {
          throw new Error("Redis command timed out.");
        }
        return command(connection.client, expiresAt);
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => {
            if (sharedConnection === connection) sharedConnection = undefined;
            // A command may already be waiting for a response. Reset the socket to clear that queue.
            if (connection.client.isOpen) connection.client.destroy();
            reject(new Error("Redis command timed out."));
          },
          Math.max(0, expiresAt - Date.now()),
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
