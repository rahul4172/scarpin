import { Hono } from "hono";
import { z } from "zod";
import { reportException } from "../lib/sentry";
import { adminRoutes } from "../modules/admin/routes";
import { authRoutes } from "../modules/auth/routes";
import { createCatalogueRoutes } from "../modules/catalogue/routes";
import { submissionRoutes } from "../modules/submissions/routes";
import { teamRoutes } from "../modules/teams/routes";
import { apiError } from "./errors";
import { healthChecks, probe } from "./health";
import { type ApiEnv, observability } from "./middleware/observability";
import { validate } from "./middleware/validate";

export function createApp(checks = healthChecks) {
  const app = new Hono<ApiEnv>().basePath("/api");

  app.use("*", observability);

  app.notFound((context) =>
    apiError(context, 404, "NOT_FOUND", "API route not found."),
  );
  app.onError((error, context) => {
    reportException(error, context.var.requestId);
    return apiError(
      context,
      500,
      "INTERNAL_ERROR",
      "An unexpected error occurred.",
    );
  });

  app.get("/health", validate("query", z.strictObject({})), async (context) => {
    context.header("Cache-Control", "no-store");
    const [database, redis] = await Promise.all([
      probe(checks.database),
      probe(checks.redis),
    ]);
    const dependencies = { database, redis };
    if (database === "down" || redis === "down") {
      return apiError(
        context,
        503,
        "SERVICE_UNAVAILABLE",
        "A dependency is unavailable.",
        dependencies,
      );
    }
    return context.json({ status: "ok", dependencies });
  });

  return app
    .route("/auth", authRoutes)
    .route("/teams", teamRoutes)
    .route("/submissions", submissionRoutes)
    .route("/", createCatalogueRoutes())
    .route("/admin", adminRoutes);
}
