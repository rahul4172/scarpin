import { expect, spyOn, test } from "bun:test";
import { context, propagation, trace } from "@opentelemetry/api";
import { close, flush, getClient } from "@sentry/node";
import { startTracing } from "../lib/otel";
import { startErrorReporting } from "../lib/sentry";
import { getPendingTrace } from "../lib/trace-drain";
import { createApp } from "./app";

test("correlates a failed request across traces, JSON logs, and Sentry without exporting input", async () => {
  const spans: unknown[] = [];
  const batchSizes: number[] = [];
  const nextSignalHandler = () => {};
  process.on("SIGTERM", nextSignalHandler);
  const existingSignalHandlers = new Set(process.listeners("SIGTERM"));
  const envelopes: unknown[] = [];
  const log = spyOn(console, "error").mockImplementation(() => {});
  const sdk = startTracing("test-api", undefined, {
    export(batch, complete) {
      batchSizes.push(batch.length);
      spans.push(
        ...batch.map((span) => ({
          name: span.name,
          attributes: span.attributes,
          traceId: span.spanContext().traceId,
          events: span.events,
        })),
      );
      complete({ code: 0 });
    },
    forceFlush: async () => {},
    shutdown: async () => {},
  });
  const uncaughtHandlers = new Set(process.listeners("uncaughtException"));
  const rejectionHandlers = new Set(process.listeners("unhandledRejection"));
  startErrorReporting("https://public@example.invalid/1", () => ({
    async send(envelope) {
      envelopes.push(envelope);
      return { statusCode: 200 };
    },
    async flush() {
      return true;
    },
  }));

  try {
    expect(
      getClient()?.getIntegrationByName("OnUncaughtException"),
    ).toBeDefined();
    expect(
      getClient()?.getIntegrationByName("OnUnhandledRejection"),
    ).toBeDefined();
    expect(getClient()?.getIntegrationByName("RequestData")).toBeUndefined();

    const app = createApp();
    app.get("/test/:id", () => {
      throw new Error("private-error-message");
    });

    const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
    const response = await app.request(
      "/api/test/private-id?token=private-query",
      {
        headers: {
          cookie: "session=private-cookie",
          traceparent: `00-${traceId}-00f067aa0ba902b7-01`,
        },
      },
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      error: { code: "INTERNAL_ERROR" },
    });
    const requestId = response.headers.get("x-request-id");
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/i);

    // Next.js may add spans of its own. Only the API instrumentation scope is exported.
    trace.getTracer("next.js").startSpan("private-framework-span").end();
    trace.getTracer("innofusion.api").startSpan("GET /api/second").end();
    expect(batchSizes).toHaveLength(0);
    const pending = getPendingTrace(requestId ?? "");
    expect(pending).toBeDefined();
    const shutdownHandler = process
      .listeners("SIGTERM")
      .find((handler) => !existingSignalHandlers.has(handler));
    expect(shutdownHandler).toBeDefined();
    shutdownHandler?.("SIGTERM");
    await pending;
    expect(batchSizes).toEqual([2]);
    await flush(2000);

    expect(spans).toMatchObject([
      {
        name: "GET /api/test/:id",
        traceId,
        attributes: {
          "request.id": requestId,
          "http.response.status_code": 500,
        },
        events: [{ name: "exception" }],
      },
      { name: "GET /api/second" },
    ]);
    expect(log).toHaveBeenCalledTimes(1);
    const requestLog = JSON.parse(log.mock.calls[0]?.[0]);
    expect(requestLog).toMatchObject({
      requestId,
      traceId,
      status: 500,
      route: "/api/test/:id",
    });

    expect(envelopes).toHaveLength(1);
    expect(envelopes[0]).toMatchObject([
      {},
      [
        [
          { type: "event" },
          { tags: { request_id: requestId, trace_id: traceId } },
        ],
      ],
    ]);
    expect(JSON.stringify([envelopes, spans, requestLog])).not.toContain(
      "private-",
    );
  } finally {
    process.off("SIGTERM", nextSignalHandler);
    await sdk?.shutdown();
    await close(2000);
    for (const handler of process.listeners("uncaughtException")) {
      if (!uncaughtHandlers.has(handler)) {
        process.off("uncaughtException", handler);
      }
    }
    for (const handler of process.listeners("unhandledRejection")) {
      if (!rejectionHandlers.has(handler)) {
        process.off("unhandledRejection", handler);
      }
    }
    log.mockRestore();
    trace.disable();
    propagation.disable();
    context.disable();
  }
});
