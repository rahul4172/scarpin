import { trace } from "@opentelemetry/api";
import {
  captureException,
  close,
  init,
  type NodeOptions,
  onUncaughtExceptionIntegration,
  onUnhandledRejectionIntegration,
} from "@sentry/node";
import { log } from "./logger";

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
    integrations: [
      onUncaughtExceptionIntegration({
        onFatalError() {
          log("error", "process.uncaught_exception");
          void close(2000).finally(() => process.exit(1));
        },
      }),
      // Sentry's warn and strict modes print unsanitized rejection reasons.
      onUnhandledRejectionIntegration({ mode: "none" }),
    ],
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
            mechanism: exception.mechanism && {
              type: exception.mechanism.type,
              handled: exception.mechanism.handled,
            },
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
