const traceDrainKey = Symbol.for("scarpin.trace-drain");
type TraceDrain = (requestId: string) => Promise<void> | undefined;

// Next.js can load instrumentation and route handlers from separate bundles.
const runtime = globalThis as typeof globalThis & {
  [traceDrainKey]?: TraceDrain;
};

export function getPendingTrace(requestId: string) {
  return runtime[traceDrainKey]?.(requestId);
}

export function registerTraceDrain(waitForTrace: TraceDrain) {
  runtime[traceDrainKey] = waitForTrace;
  return () => {
    if (runtime[traceDrainKey] === waitForTrace) delete runtime[traceDrainKey];
  };
}
