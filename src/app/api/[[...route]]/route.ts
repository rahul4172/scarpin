import { after } from "next/server";
import { getPendingTrace } from "@/lib/trace-drain";
import { createApp } from "@/server/app";

export const runtime = "nodejs";

const app = createApp();

async function handle(request: Request) {
  const response = await app.fetch(request);
  const requestId = response.headers.get("X-Request-ID");
  const pending = requestId && getPendingTrace(requestId);
  // Track the existing batch export so Next can drain it without flushing per request.
  if (pending) after(() => pending);
  return response;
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
