import { expect, test } from "bun:test";
import { Hono } from "hono";
import { rateLimit } from "./rate-limit";

const policy = {
  namespace: "example",
  limit: 2,
  windowMs: 5000,
  identify: () => "internal-user-id",
};

test("allows requests up to the limit and returns a rounded Retry-After", async () => {
  let calls = 0;
  const app = new Hono().get(
    "/",
    rateLimit(policy, async (key, window, limit) => {
      expect(key).toBe(
        "rate-limit:v1:example:9061a673256be1d5542cd99c47f55d748911872fb1c4a1a2e7a576876fdc470b",
      );
      expect(window).toBe(5000);
      expect(limit).toBe(2);
      calls++;
      return calls <= limit ? [1, 0] : [0, 2501];
    }),
    (context) => context.text("ok"),
  );

  expect((await app.request("/")).status).toBe(200);
  expect((await app.request("/")).status).toBe(200);
  const limited = await app.request("/");
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("3");
  expect(await limited.json()).toMatchObject({
    error: { code: "RATE_LIMIT_EXCEEDED" },
  });
});

test("fails closed for a Redis error or unexpected response", async () => {
  const run = async (store: () => Promise<unknown>) =>
    new Hono()
      .get("/", rateLimit(policy, store), (context) => context.text("ok"))
      .request("/");

  expect(
    (
      await run(async () => {
        throw new Error("Redis unavailable");
      })
    ).status,
  ).toBe(503);
  expect((await run(async () => [5, -10])).status).toBe(503);
});

test("fails closed when the route cannot resolve an identity", async () => {
  const app = new Hono().get(
    "/",
    rateLimit({ ...policy, identify: () => undefined }),
    (context) => context.text("ok"),
  );
  expect((await app.request("/")).status).toBe(503);
});
