const traceFlusherKey = Symbol.for("scarpin.trace-flusher");
type Flusher = () => Promise<void>;

// Next.js can load instrumentation and route handlers from separate bundles.
const runtime = globalThis as typeof globalThis & {
  [traceFlusherKey]?: Flusher;
};

export function getTraceFlusher() {
  return runtime[traceFlusherKey];
}

export function registerTraceFlusher(flush: Flusher) {
  runtime[traceFlusherKey] = flush;
  return () => {
    if (runtime[traceFlusherKey] === flush) delete runtime[traceFlusherKey];
  };
}
