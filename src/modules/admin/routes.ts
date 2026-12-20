import { type Context, Hono } from "hono";
import { apiError } from "../../server/errors";
import {
  type AuthEnv,
  clientAddress,
  requireSession,
} from "../../server/middleware/auth";
import { requireOrigin } from "../../server/middleware/origin";
import { requireRole } from "../../server/middleware/rbac";
import { validate } from "../../server/middleware/validate";
import { CatalogueCacheUnavailable } from "../catalogue/cache";
import type { AdminActor } from "./audit";
import {
  catalogueId,
  createDomainInput,
  createProblemInput,
  emptyAdminQuery,
  publicationInput,
  updateDomainInput,
  updateProblemInput,
} from "./schema";
import {
  CatalogueMutationError,
  createDomain,
  createProblem,
  setDomainPublication,
  setProblemPublication,
  updateDomain,
  updateProblem,
} from "./service";

export const adminRoutes = new Hono<AuthEnv>();
adminRoutes.use("*", async (context, next) => {
  context.header("Cache-Control", "no-store");
  await next();
});

adminRoutes.use(
  "*",
  requireSession,
  requireRole("ADMIN"),
  requireOrigin,
  clientAddress,
);

async function reply<T>(
  context: Context<AuthEnv>,
  status: 200 | 201,
  mutation: (actor: AdminActor) => Promise<T>,
) {
  try {
    const item = await mutation({
      userId: context.var.principal.userId,
      ipAddress: context.var.clientIp,
    });
    return context.json({ item }, status);
  } catch (error) {
    if (error instanceof CatalogueMutationError) {
      return apiError(context, error.status, error.code, error.message);
    }
    if (error instanceof CatalogueCacheUnavailable) {
      return apiError(
        context,
        503,
        "CATALOGUE_CACHE_UNAVAILABLE",
        "Catalogue changes are temporarily unavailable.",
      );
    }
    throw error;
  }
}

adminRoutes.post(
  "/domains",
  validate("query", emptyAdminQuery),
  validate("json", createDomainInput),
  (context) =>
    reply(context, 201, (actor) =>
      createDomain(actor, context.req.valid("json")),
    ),
);
adminRoutes.patch(
  "/domains/:id",
  validate("param", catalogueId),
  validate("query", emptyAdminQuery),
  validate("json", updateDomainInput),
  (context) =>
    reply(context, 200, (actor) =>
      updateDomain(
        actor,
        context.req.valid("param").id,
        context.req.valid("json"),
      ),
    ),
);
adminRoutes.post(
  "/problems",
  validate("query", emptyAdminQuery),
  validate("json", createProblemInput),
  (context) =>
    reply(context, 201, (actor) =>
      createProblem(actor, context.req.valid("json")),
    ),
);
adminRoutes.patch(
  "/problems/:id",
  validate("param", catalogueId),
  validate("query", emptyAdminQuery),
  validate("json", updateProblemInput),
  (context) =>
    reply(context, 200, (actor) =>
      updateProblem(
        actor,
        context.req.valid("param").id,
        context.req.valid("json"),
      ),
    ),
);

adminRoutes.patch(
  "/domains/:id/publication",
  validate("param", catalogueId),
  validate("query", emptyAdminQuery),
  validate("json", publicationInput),
  (context) =>
    reply(context, 200, (actor) =>
      setDomainPublication(
        actor,
        context.req.valid("param").id,
        context.req.valid("json").isPublished,
      ),
    ),
);
adminRoutes.patch(
  "/problems/:id/publication",
  validate("param", catalogueId),
  validate("query", emptyAdminQuery),
  validate("json", publicationInput),
  (context) =>
    reply(context, 200, (actor) =>
      setProblemPublication(
        actor,
        context.req.valid("param").id,
        context.req.valid("json").isPublished,
      ),
    ),
);
