import { setTimeout as delay } from "node:timers/promises";
import { getDatabase } from "../db";
import { log } from "../lib/logger";
import { dispatchFileScan } from "../modules/submissions/outbox";

const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());

try {
  while (!stop.signal.aborted) {
    const worked = await dispatchFileScan().catch(() => {
      log("error", "submissions.scan_dispatch_unavailable");
      return false;
    });
    if (!worked) await delay(2000, undefined, { signal: stop.signal });
  }
} catch (error) {
  if (!stop.signal.aborted) throw error;
} finally {
  await getDatabase().close();
}
