import { expect, test } from "bun:test";
import { createApp } from "./app";

const ready = async () => {};

test("health reports both dependencies and disables response caching", async () => {
  const app = createApp({ database: ready, redis: ready });
  const response = await app.request("/api/health");

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    status: "ok",
    dependencies: { database: "up", redis: "up" },
  });
});

test("health returns 503 without leaking driver diagnostics", async () => {
  const app = createApp({
    database: ready,
    redis: async () => {
      throw new Error("private connection diagnostics");
    },
  });
  const response = await app.request("/api/health");

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    error: {
      code: "SERVICE_UNAVAILABLE",
      message: "A dependency is unavailable.",
      details: { database: "up", redis: "down" },
    },
  });
});
