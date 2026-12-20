import { createHash, randomUUID } from "node:crypto";
import { trace } from "@opentelemetry/api";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "../../db";
import { loadRuntimeEnv } from "../../lib/env";
import { log } from "../../lib/logger";
import { runRedisCommand } from "../../lib/redis";

const stateKey = "catalogue:v1:{public}:state";
const keyPrefix = "catalogue:v2:{public}:list:";
// Reserve this application advisory lock for catalogue writers and fence recovery.
const catalogueLock = sql`52703981, 5`;

const lookup = `
local state = redis.call('GET', KEYS[1])
if not state then
  return {2}
end
if string.sub(state, 1, 6) == 'write:' then
  return {0, state}
end
local entry = redis.call('HMGET', KEYS[2], 'generation', 'payload')
local payload = false
if entry[1] == state then
  payload = entry[2]
end
return {1, state, payload}
`;

const storeIfCurrent = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  redis.call('HSET', KEYS[2], 'generation', ARGV[1], 'payload', ARGV[2])
  redis.call('EXPIRE', KEYS[2], ARGV[3])
  return 1
end
return 0
`;

const rotateGeneration = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
end
return 0
`;

const changeReply = z.union([z.literal(0), z.literal(1)]);
const lookupReply = z.union([
  z.tuple([z.literal(2)]),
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
  recover: (fence?: string) => Promise<boolean>;
};

const redisStore: CacheStore = {
  async read(variant) {
    const value = await runRedisCommand((redis) =>
      redis.eval(lookup, {
        keys: [stateKey, `${keyPrefix}${variant}`],
      }),
    );
    return lookupReply.parse(value);
  },
  async write(variant, generation, payload, ttl) {
    const value = await runRedisCommand((redis) =>
      redis.eval(storeIfCurrent, {
        keys: [stateKey, `${keyPrefix}${variant}`],
        arguments: [generation, payload, String(ttl)],
      }),
    );
    return changeReply.parse(value);
  },
  async recover(fence) {
    return getDatabase().db.transaction(async (tx) => {
      const result = await tx.execute<{ acquired: boolean }>(
        sql`select pg_try_advisory_xact_lock(${catalogueLock}) as acquired`,
      );
      if (!result.rows[0]?.acquired) return false;

      if (fence) {
        await finishWrite(fence);
      } else {
        // A Redis restart or eviction can discard the fence during a write.
        // Opening a new generation must also wait until that write releases the lock.
        const reply = await runRedisCommand((redis) =>
          redis.set(stateKey, randomUUID(), { NX: true }),
        );
        z.literal("OK").nullable().parse(reply);
      }
      return true;
    });
  },
};

async function finishWrite(fence: string) {
  const value = await runRedisCommand((redis) =>
    redis.eval(rotateGeneration, {
      keys: [stateKey],
      arguments: [fence, randomUUID()],
    }),
  );
  changeReply.parse(value);
}

type CatalogueDatabase = ReturnType<typeof getDatabase>["db"];
export type CatalogueTransaction = Parameters<
  Parameters<CatalogueDatabase["transaction"]>[0]
>[0];

export class CatalogueCacheUnavailable extends Error {}

export async function withCatalogueWrite<T>(
  mutate: (tx: CatalogueTransaction) => Promise<T>,
) {
  const fence = `write:${randomUUID()}`;
  const result = await getDatabase().db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${catalogueLock})`);
    try {
      const reply = await runRedisCommand((redis) =>
        redis.set(stateKey, fence),
      );
      z.literal("OK").parse(reply);
    } catch {
      throw new CatalogueCacheUnavailable(
        "Could not establish the catalogue write fence.",
      );
    }
    return mutate(tx);
  });

  // Compare the token so a delayed completion cannot reopen a newer writer's fence.
  await finishWrite(fence).catch(() =>
    log("error", "catalogue.cache_invalidation_failed"),
  );
  return result;
}

function traceCache(outcome: "hit" | "miss" | "bypass" | "invalid") {
  trace.getActiveSpan()?.setAttribute("catalogue.cache", outcome);
}

export async function cachedList<T>(
  filters: readonly (string | number | null)[],
  schema: z.ZodType<T>,
  load: () => Promise<T>,
  {
    store = redisStore,
    ttl = loadRuntimeEnv().CATALOGUE_CACHE_TTL_SECONDS,
    shouldStore,
  }: {
    store?: CacheStore;
    ttl?: number;
    shouldStore?: (value: T) => Promise<boolean>;
  } = {},
) {
  const variant = createHash("sha256")
    .update(JSON.stringify(filters))
    .digest("hex");
  let entry = await store.read(variant).catch(() => undefined);
  if (entry && entry[0] !== 1) {
    const recovered = await store.recover(entry[1]).catch(() => {
      log("error", "catalogue.cache_recovery_failed");
      return false;
    });
    if (recovered) entry = await store.read(variant).catch(() => undefined);
  }
  if (!entry || entry[0] !== 1) {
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
  if (shouldStore && !(await shouldStore(value).catch(() => false))) {
    return value;
  }
  await store
    .write(variant, generation, JSON.stringify(value), ttl)
    .catch(() => {
      log("error", "catalogue.cache_write_failed");
    });
  return value;
}
