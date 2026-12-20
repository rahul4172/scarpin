import { createMiddleware } from "hono/factory";
import { loadAuthEnv } from "../../lib/env";
import { apiError } from "../errors";
import type { ApiEnv } from "./observability";

export const requireOrigin = createMiddleware<ApiEnv>(async (context, next) => {
  const expectedOrigin = new URL(loadAuthEnv().BETTER_AUTH_URL).origin;
  if (context.req.header("origin") !== expectedOrigin) {
    return apiError(
      context,
      403,
      "INVALID_ORIGIN",
      "The request origin is not authorized.",
    );
  }
  return next();
});
