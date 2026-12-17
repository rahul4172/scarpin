import { createClient } from "redis";
import { loadRuntimeEnv } from "./env";

function createRedisClient() {
  const client = createClient({
    url: loadRuntimeEnv().REDIS_URL,
    disableOfflineQueue: true,
    commandsQueueMaxLength: 1000,
    socket: { connectTimeout: 1000, reconnectStrategy: false },
  });

  // Commands and connect() report errors to callers. The event must have a listener.
  client.on("error", () => {});
  return client;
}

let client: ReturnType<typeof createRedisClient> | undefined;
let connecting: Promise<unknown> | undefined;

export async function getRedis() {
  client ??= createRedisClient();
  if (!client.isReady) {
    connecting ??= client.connect().finally(() => {
      connecting = undefined;
    });
    await connecting;
  }
  return client;
}
