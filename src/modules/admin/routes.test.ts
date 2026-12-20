import { expect, test } from "bun:test";
import { createApp } from "../../server/app";

test("the production admin catalogue router requires a session", async () => {
  const response = await createApp().request("/api/admin/domains", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({
    error: { code: "UNAUTHENTICATED" },
  });
});
