import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { log } from "./logger";
import { registerTraceFlusher } from "./trace-flush";

type TraceExporter = Pick<
  OTLPTraceExporter,
  "export" | "shutdown" | "forceFlush"
>;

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
      destination.export(apiSpans, callback);
    },
    forceFlush: () => destination.forceFlush(),
    shutdown: () => {
      unregister();
      return destination.shutdown();
    },
  });
  const unregister = registerTraceFlusher(async () => {
    try {
      await processor.forceFlush();
    } catch {
      log("error", "otel.flush_failed");
    }
  });

  const sdk = new NodeSDK({
    autoDetectResources: false,
    logRecordProcessors: [],
    serviceName,
    spanProcessors: [processor],
  });
  sdk.start();
  return sdk;
}
