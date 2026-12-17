import { trace } from "@opentelemetry/api";
import { captureException, init, type NodeOptions } from "@sentry/node";

export function startErrorReporting(
  dsn?: string,
  transport?: NodeOptions["transport"],
) {
  if (!dsn) return;

  init({
    dsn,
    transport,
    skipOpenTelemetrySetup: true,
    defaultIntegrations: false,
    sendDefaultPii: false,
    beforeSend(event) {
      return {
        ...event,
        request: undefined,
        user: undefined,
        extra: undefined,
        breadcrumbs: undefined,
        exception: {
          values: event.exception?.values?.map((exception) => ({
            type: "Error",
            value: "Unhandled application error",
            stacktrace: exception.stacktrace,
          })),
        },
      };
    },
  });
}

export function reportException(error: unknown, requestId: string) {
  const span = trace.getActiveSpan();
  const traceId = span?.spanContext().traceId;
  captureException(error, {
    tags: { request_id: requestId, trace_id: traceId },
  });
}
