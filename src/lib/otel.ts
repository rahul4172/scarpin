import { TraceFlags } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";
import {
  BatchSpanProcessor,
  type ReadableSpan,
} from "@opentelemetry/sdk-trace-base";
import { log } from "./logger";
import { registerTraceDrain } from "./trace-drain";

type TraceExporter = Pick<
  OTLPTraceExporter,
  "export" | "shutdown" | "forceFlush"
>;

const signals = ["SIGINT", "SIGTERM"] as const;

function requestId(span: ReadableSpan) {
  const id = span.attributes["request.id"];
  return typeof id === "string" ? id : undefined;
}

export function startTracing(
  serviceName: string,
  endpoint?: string,
  exporter?: TraceExporter,
) {
  if (!exporter) {
    if (!endpoint) return;
    const url = new URL(endpoint);
    url.pathname = `${url.pathname.replace(/\/$/, "")}/v1/traces`;
    exporter = new OTLPTraceExporter({ url: url.href });
  }
  const destination = exporter;
  const pending = new Map<
    string,
    { promise: Promise<void>; settle: () => void }
  >();
  const unregister = registerTraceDrain((id) => pending.get(id)?.promise);

  const processor = new BatchSpanProcessor({
    export(spans, callback) {
      // Only our request spans carry attributes selected for export.
      const apiSpans = spans.filter(
        (span) => span.instrumentationLibrary.name === "innofusion.api",
      );
      if (apiSpans.length === 0) {
        callback({ code: 0 }); // OpenTelemetry ExportResultCode.SUCCESS
        return;
      }
      destination.export(apiSpans, (result) => {
        for (const span of apiSpans) {
          const id = requestId(span);
          if (id) pending.get(id)?.settle();
        }
        callback(result);
      });
    },
    forceFlush: () => destination.forceFlush(),
    shutdown: () => destination.shutdown(),
  });

  const flushOnSignal = () => {
    for (const signal of signals) process.off(signal, flushOnSignal);
    // Next owns the signal and drains requests. Its after() tasks hold the
    // process open until each pending span's export attempt is complete.
    void processor.forceFlush().catch(() => log("error", "otel.flush_failed"));
  };

  for (const signal of signals) {
    // Standalone scripts keep Node's normal signal behavior.
    if (process.listenerCount(signal) > 0) {
      process.prependOnceListener(signal, flushOnSignal);
    }
  }

  const sdk = new NodeSDK({
    autoDetectResources: false,
    logRecordProcessors: [],
    serviceName,
    spanProcessors: [
      {
        onStart: (span, parent) => processor.onStart(span, parent),
        onEnd(span) {
          if (
            span.instrumentationLibrary.name !== "innofusion.api" ||
            !(span.spanContext().traceFlags & TraceFlags.SAMPLED)
          )
            return;

          const id = requestId(span);
          if (id) {
            const { promise, resolve } = Promise.withResolvers<void>();
            // A buffer overflow can drop a span before export. Bound the wait.
            const timer = setTimeout(() => pending.get(id)?.settle(), 15_000);
            timer.unref();
            pending.set(id, {
              promise,
              settle() {
                clearTimeout(timer);
                pending.delete(id);
                resolve();
              },
            });
          }
          processor.onEnd(span);
        },
        forceFlush: () => processor.forceFlush(),
        async shutdown() {
          for (const signal of signals) process.off(signal, flushOnSignal);
          unregister();
          try {
            await processor.shutdown();
          } finally {
            for (const item of pending.values()) item.settle();
          }
        },
      },
    ],
  });
  sdk.start();
  return sdk;
}
