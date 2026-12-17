import { Hono } from "hono";
import { apiError } from "./errors";

export function createApp() {
  const app = new Hono().basePath("/api");

  app.notFound((context) =>
    apiError(context, 404, "NOT_FOUND", "API route not found."),
  );
  app.onError((_error, context) =>
    apiError(context, 500, "INTERNAL_ERROR", "An unexpected error occurred."),
  );

  return app;
}

export const app = createApp();
