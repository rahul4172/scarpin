import { randomUUID } from "node:crypto";
import { createMiddleware } from "hono/factory";
import { routePath } from "hono/route";
import { log } from "../../lib/logger";

export type ApiEnv = { Variables: { requestId: string } };

export const observability = createMiddleware<ApiEnv>(async (context, next) => {
  const started = performance.now();
  const requestId = randomUUID();
  context.set("requestId", requestId);
  context.header("X-Request-ID", requestId);

  await next();

  const status = context.res.status;
  log(status >= 500 ? "error" : "info", "api.request", {
    requestId,
    method: context.req.method,
    route: routePath(context, -1),
    status,
    durationMs: Math.round(performance.now() - started),
  });
});
