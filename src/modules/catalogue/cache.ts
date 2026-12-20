import { createHash, randomUUID } from "node:crypto";
import { trace } from "@opentelemetry/api";
import { z } from "zod";
import { loadRuntimeEnv } from "../../lib/env";
import { log } from "../../lib/logger";
import { runRedisCommand } from "../../lib/redis";

const stateKey = "catalogue:v1:state";
const keyPrefix = "catalogue:v1:list:";

const lookup = `
local state = redis.call('GET', KEYS[1])
if not state then
  state = ARGV[1]
  redis.call('SET', KEYS[1], state)
end
if string.sub(state, 1, 6) == 'write:' then
  return {0, state}
end
local payload = redis.call('GET', ARGV[2] .. state .. ':' .. ARGV[3])
return {1, state, payload}
`;

const storeIfCurrent = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
end
return false
`;

const lookupReply = z.union([
  z.tuple([z.literal(0), z.templateLiteral(["write:", z.uuid()])]),
  z.tuple([z.literal(1), z.uuid(), z.string().nullable()]),
]);

type CacheStore = {
  read: (variant: string) => Promise<z.infer<typeof lookupReply>>;
  write: (
    variant: string,
    generation: string,
    payload: string,
    ttl: number,
  ) => Promise<unknown>;
};

const redisStore: CacheStore = {
  async read(variant) {
    const value = await runRedisCommand((redis) =>
      redis.eval(lookup, {
        keys: [stateKey],
        arguments: [randomUUID(), keyPrefix, variant],
      }),
    );
    return lookupReply.parse(value);
  },
  write(variant, generation, payload, ttl) {
    return runRedisCommand((redis) =>
      redis.eval(storeIfCurrent, {
        keys: [stateKey, `${keyPrefix}${generation}:${variant}`],
        arguments: [generation, payload, String(ttl)],
      }),
    );
  },
};

function traceCache(outcome: "hit" | "miss" | "bypass" | "invalid") {
  trace.getActiveSpan()?.setAttribute("catalogue.cache", outcome);
}

export async function cachedList<T>(
  filters: readonly (string | number | null)[],
  schema: z.ZodType<T>,
  load: () => Promise<T>,
  store = redisStore,
  ttl = loadRuntimeEnv().CATALOGUE_CACHE_TTL_SECONDS,
) {
  const variant = createHash("sha256")
    .update(JSON.stringify(filters))
    .digest("hex");
  const entry = await store.read(variant).catch(() => undefined);
  if (!entry || entry[0] === 0) {
    traceCache("bypass");
    return load();
  }

  const [, generation, payload] = entry;

  if (payload !== null) {
    try {
      const decoded = schema.safeParse(JSON.parse(payload));
      if (decoded.success) {
        traceCache("hit");
        return decoded.data;
      }
    } catch {
      // Invalid cache entries are treated as misses.
    }
  }

  traceCache(payload === null ? "miss" : "invalid");
  const value = await load();
  await store
    .write(variant, generation, JSON.stringify(value), ttl)
    .catch(() => {
      log("error", "catalogue.cache_write_failed");
    });
  return value;
}
