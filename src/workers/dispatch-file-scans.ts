import { setTimeout as delay } from "node:timers/promises";
import { openDatabase } from "../db";
import { loadRuntimeEnv } from "../lib/env";
import { log } from "../lib/logger";
import {
  configureFileScanQueue,
  dispatchFileScan,
} from "../modules/submissions/outbox";

const env = loadRuntimeEnv();
const queue = configureFileScanQueue(env);
const database = openDatabase(env);
const stop = new AbortController();
let shutdownTimer: ReturnType<typeof setTimeout> | undefined;

function requestStop() {
  if (stop.signal.aborted) return;
  shutdownTimer = setTimeout(() => {
    log("error", "submissions.scan_dispatch_shutdown_timeout");
    process.exit(1);
  }, 10_000).unref();
  stop.abort();
}

process.once("SIGINT", requestStop);
process.once("SIGTERM", requestStop);

try {
  while (!stop.signal.aborted) {
    const worked = await dispatchFileScan(undefined, {
      database,
      queue,
      signal: stop.signal,
    }).catch(() => {
      if (!stop.signal.aborted)
        log("error", "submissions.scan_dispatch_unavailable");
      return false;
    });
    if (!worked) await delay(2000, undefined, { signal: stop.signal });
  }
} catch (error) {
  if (!stop.signal.aborted) throw error;
} finally {
  try {
    await database.close();
  } finally {
    clearTimeout(shutdownTimer);
  }
}
