import { Hono } from "hono";
import type { ApiEnv } from "../../server/middleware/observability";
import { validate } from "../../server/middleware/validate";
import { domainsQuery, problemsQuery } from "./schema";
import { listDomains, listProblems } from "./service";

export function createCatalogueRoutes(
  services = { listDomains, listProblems },
) {
  const routes = new Hono<ApiEnv>();

  routes.get("/domains", validate("query", domainsQuery), async (context) => {
    context.header("Cache-Control", "no-store");
    const result = await services.listDomains(context.req.valid("query"));
    return context.json(result);
  });

  routes.get("/problems", validate("query", problemsQuery), async (context) => {
    context.header("Cache-Control", "no-store");
    const result = await services.listProblems(context.req.valid("query"));
    return context.json(result);
  });

  return routes;
}
