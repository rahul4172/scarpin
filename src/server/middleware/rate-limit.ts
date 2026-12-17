import { createHash, randomUUID } from "node:crypto";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import { getRedis } from "../../lib/redis";
import { apiError } from "../errors";

const slidingWindow = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local window = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, tonumber(oldest[2]) + window - now}
end
redis.call('ZADD', KEYS[1], now, ARGV[3])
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
  const redis = await getRedis();
  return redis.withAbortSignal(AbortSignal.timeout(1000)).eval(slidingWindow, {
    keys: [key],
    arguments: [String(windowMs), String(limit), randomUUID()],
  });
}

type RateLimitOptions = {
  namespace: string;
  limit: number;
  windowMs: number;
  identify: (context: Context) => string | undefined;
};

/** @public Register after the route resolves a verified or trusted client identity. */
export function rateLimit(options: RateLimitOptions, store = consume) {
  const { namespace, limit, windowMs, identify } = options;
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
    let allowed: 0 | 1;
    let retryMs: number;
    try {
      [allowed, retryMs] = decisionSchema.parse(
        await store(`rate-limit:v1:${namespace}:${digest}`, windowMs, limit),
      );
    } catch {
      return apiError(
        context,
        503,
        "RATE_LIMIT_UNAVAILABLE",
        "Rate limiting is unavailable.",
      );
    }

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
