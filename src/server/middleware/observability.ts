import { randomUUID } from "node:crypto";
import {
  context as otelContext,
  propagation,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { createMiddleware } from "hono/factory";
import { routePath } from "hono/route";
import { log } from "../../lib/logger";

export type ApiEnv = {
  Bindings: { requestId?: string };
  Variables: { requestId: string; clientIp?: string };
};

export const observability = createMiddleware<ApiEnv>((context, next) => {
  const started = performance.now();
  const requestId = context.env?.requestId ?? randomUUID();
  const method = context.req.method;
  const route = routePath(context, -1);
  const parent = propagation.extract(otelContext.active(), {
    traceparent: context.req.header("traceparent"),
    tracestate: context.req.header("tracestate"),
  });

  context.set("requestId", requestId);
  context.header("X-Request-ID", requestId);

  return trace.getTracer("innofusion.api").startActiveSpan(
    `${method} ${route}`,
    {
      kind: SpanKind.SERVER,
      attributes: {
        "request.id": requestId,
        "http.request.method": method,
        "http.route": route,
      },
    },
    parent,
    async (span) => {
      try {
        await next();
      } finally {
        const status = context.res.status;
        span.setAttribute("http.response.status_code", status);
        if (status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
        if (context.error) {
          span.recordException("Unhandled application error");
        }
        const spanContext = span.spanContext();
        span.end();
        log(status >= 500 ? "error" : "info", "api.request", {
          requestId,
          ...(trace.isSpanContextValid(spanContext)
            ? { traceId: spanContext.traceId }
            : {}),
          method,
          route,
          status,
          durationMs: Math.round(performance.now() - started),
        });
      }
    },
  );
});
