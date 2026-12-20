import { Hono } from "hono";
import { clientAddress } from "../../server/middleware/auth";
import type { ApiEnv } from "../../server/middleware/observability";
import { rateLimit } from "../../server/middleware/rate-limit";
import { validate } from "../../server/middleware/validate";
import { domainsQuery, problemsQuery } from "./schema";
import { listDomains, listProblems } from "./service";

export function createCatalogueRoutes(
  services = { listDomains, listProblems },
  rateLimitStore?: Parameters<typeof rateLimit>[1],
) {
  const routes = new Hono<ApiEnv>();
  const limit = 120;
  const windowMs = 60_000;
  let fallbackWindowEnds = 0;
  let fallbackRequests = 0;
  const limitCatalogue = rateLimit(
    {
      namespace: "catalogue-client",
      limit,
      windowMs,
      identify: (context) => context.get("clientIp") ?? "unattributed",
      fallback() {
        // Share a bounded budget across both endpoints during Redis outages.
        const now = performance.now();
        if (now >= fallbackWindowEnds) {
          fallbackWindowEnds = now + windowMs;
          fallbackRequests = 0;
        }
        if (fallbackRequests >= limit) {
          return [0, Math.ceil(fallbackWindowEnds - now)];
        }
        fallbackRequests++;
        return [1, 0];
      },
    },
    rateLimitStore,
  );

  routes.get(
    "/domains",
    validate("query", domainsQuery),
    clientAddress,
    limitCatalogue,
    async (context) => {
      context.header("Cache-Control", "no-store");
      const result = await services.listDomains(context.req.valid("query"));
      return context.json(result);
    },
  );

  routes.get(
    "/problems",
    validate("query", problemsQuery),
    clientAddress,
    limitCatalogue,
    async (context) => {
      context.header("Cache-Control", "no-store");
      const result = await services.listProblems(context.req.valid("query"));
      return context.json(result);
    },
  );

  return routes;
}
