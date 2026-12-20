import { createHash, randomUUID } from "node:crypto";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import { runRedisCommand } from "../../lib/redis";
import { apiError } from "../errors";

const slidingWindow = `
local function currentTimeMs()
  local time = redis.call('TIME')
  return tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
end
local now = currentTimeMs()
local expiresAt = tonumber(ARGV[4])
if now >= expiresAt then
  return redis.error_reply('ERR Rate limit command expired')
end
local window = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, tonumber(oldest[2]) + window - now}
end
local admittedAt = currentTimeMs()
if admittedAt >= expiresAt then
  return redis.error_reply('ERR Rate limit command expired')
end
redis.call('ZADD', KEYS[1], admittedAt, ARGV[3])
redis.call('PEXPIRE', KEYS[1], window)
return {1, 0}
`;

const decisionSchema = z.tuple([
  z.union([z.literal(0), z.literal(1)]),
  z.int().nonnegative(),
]);

async function consume(
  key: string,
  windowMs: number,
  limit: number,
): Promise<unknown> {
  return runRedisCommand(async (redis, remainingMs) => {
    const [seconds, microseconds] = await redis.time();
    const remaining = remainingMs();
    if (remaining === 0) throw new Error("Rate limit command expired.");

    // Budget the second round trip using a Redis timestamp and the local monotonic clock.
    const expiresAt =
      Number(seconds) * 1000 +
      Math.floor(Number(microseconds) / 1000) +
      remaining;
    return redis.eval(slidingWindow, {
      keys: [key],
      arguments: [
        String(windowMs),
        String(limit),
        randomUUID(),
        String(expiresAt),
      ],
    });
  });
}

type RateLimitOptions = {
  namespace: string;
  limit: number;
  windowMs: number;
  identify: (context: Context) => string | undefined;
  fallback?: () => z.infer<typeof decisionSchema>;
};

/** @public Register after the route resolves a verified or trusted client identity. */
export function rateLimit(options: RateLimitOptions, store = consume) {
  const { namespace, limit, windowMs, identify, fallback } = options;
  if (
    !/^[a-z0-9-]+$/.test(namespace) ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isSafeInteger(windowMs) ||
    windowMs < 1
  ) {
    throw new Error("Invalid rate limit policy.");
  }

  return createMiddleware(async (context, next) => {
    const identity = identify(context);
    if (!identity) {
      return apiError(
        context,
        503,
        "RATE_LIMIT_UNAVAILABLE",
        "Rate limiting is unavailable.",
      );
    }

    const digest = createHash("sha256").update(identity).digest("hex");
    let result: unknown;
    try {
      result = await store(
        `rate-limit:v1:${namespace}:${digest}`,
        windowMs,
        limit,
      );
    } catch {
      result = fallback?.();
    }

    const decision = decisionSchema.safeParse(result);
    if (!decision.success) {
      return apiError(
        context,
        503,
        "RATE_LIMIT_UNAVAILABLE",
        "Rate limiting is unavailable.",
      );
    }

    const [allowed, retryMs] = decision.data;
    if (!allowed) {
      context.header(
        "Retry-After",
        String(Math.max(1, Math.ceil(retryMs / 1000))),
      );
      return apiError(
        context,
        429,
        "RATE_LIMIT_EXCEEDED",
        "Too many requests.",
      );
    }

    await next();
  });
}
