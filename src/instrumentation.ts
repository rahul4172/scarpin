import type { Instrumentation } from "next";

export async function register() {
  // Local UI previews can start without the API/provider credentials. This is
  // never honored in production, where runtime configuration stays required.
  const uiOnly =
    process.env.NODE_ENV !== "production" &&
    process.env.SCARPIN_UI_ONLY === "1";

  if (
    !uiOnly &&
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { loadRuntimeEnv } = await import("./lib/env");
    const env = loadRuntimeEnv();

    if (env.OTEL_EXPORTER_OTLP_ENDPOINT) {
      const { startTracing } = await import("./lib/otel");
      startTracing(env.OTEL_SERVICE_NAME, env.OTEL_EXPORTER_OTLP_ENDPOINT);
    }

    if (env.SENTRY_DSN) {
      const { startErrorReporting } = await import("./lib/sentry");
      startErrorReporting(env.SENTRY_DSN);
    }
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { randomUUID } = await import("node:crypto");
    const { log } = await import("./lib/logger");
    const { reportException } = await import("./lib/sentry");
    const requestId = randomUUID();
    log("error", "next.request_error", { requestId });
    reportException(error, requestId);
  }
};
