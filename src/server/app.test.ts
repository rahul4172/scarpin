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

test("adds a server-generated request ID to errors without echoing input", async () => {
  const app = createApp({ database: ready, redis: ready });
  const response = await app.request("/api/missing?token=secret", {
    headers: { "X-Request-ID": "spoofed" },
  });

  expect(response.status).toBe(404);
  expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/i);
  expect(await response.json()).toEqual({
    error: {
      code: "NOT_FOUND",
      message: "API route not found.",
      details: null,
    },
  });
});

test("Next.js API entry delegates requests to the Hono validator", async () => {
  const { GET } = await import("../app/api/[[...route]]/route");
  const response = await GET(
    new Request("http://localhost/api/health?unexpected=1"),
  );

  expect(response.status).toBe(400);
  expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/i);
  expect(await response.json()).toMatchObject({
    error: { code: "VALIDATION_ERROR", details: { target: "query" } },
  });
});
