import { after } from "next/server";
import { getTraceFlusher } from "@/lib/trace-flush";
import { createApp } from "@/server/app";

export const runtime = "nodejs";

const app = createApp();

async function handle(request: Request) {
  try {
    return await app.fetch(request);
  } finally {
    const flush = getTraceFlusher();
    // Next.js awaits after() during its own graceful shutdown.
    if (flush) after(flush);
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
