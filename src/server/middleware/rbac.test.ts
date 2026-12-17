import { expect, test } from "bun:test";
import { Hono } from "hono";
import { type AuthEnv, requireSession } from "./auth";
import { requireRole } from "./rbac";

test("session middleware denies an anonymous request", async () => {
  const app = new Hono<AuthEnv>();
  app.get("/protected", requireSession, (context) => context.text("allowed"));

  const response = await app.request("/protected");

  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({
    error: { code: "UNAUTHENTICATED" },
  });
});

test("role guards deny cross-role access and allow the requested role", async () => {
  const app = new Hono<AuthEnv>();
  app.get(
    "/admin",
    async (context, next) => {
      const role =
        context.req.header("fixture-role") === "admin" ? "ADMIN" : "EVALUATOR";
      context.set("principal", { userId: "fixture-user", role });
      await next();
    },
    requireRole("ADMIN"),
    (context) => context.text("allowed"),
  );

  expect((await app.request("/admin")).status).toBe(403);
  const response = await app.request("/admin", {
    headers: { "fixture-role": "admin" },
  });
  expect(response.status).toBe(200);
});
