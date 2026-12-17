import { createApp } from "@/server/app";

export const runtime = "nodejs";

const app = createApp();

function handle(request: Request) {
  return app.fetch(request);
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
