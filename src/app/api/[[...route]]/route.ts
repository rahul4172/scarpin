import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { getPendingTrace } from "@/lib/trace-drain";
import { createApp } from "@/server/app";

export const runtime = "nodejs";

const app = createApp();

async function handle(request: Request) {
  const requestId = randomUUID();
  try {
    return await app.fetch(request, { requestId });
  } finally {
    const pending = getPendingTrace(requestId);
    // Next can drain the existing batch export even when Hono rejects.
    if (pending) after(() => pending);
  }
}

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
  handle as HEAD,
  handle as OPTIONS,
};
