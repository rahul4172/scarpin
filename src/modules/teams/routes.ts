import { type Context, Hono } from "hono";
import { apiError } from "../../server/errors";
import { type AuthEnv, requireSession } from "../../server/middleware/auth";
import { requireOrigin } from "../../server/middleware/origin";
import { requireRole } from "../../server/middleware/rbac";
import { validate } from "../../server/middleware/validate";
import { createTeamInput, emptyTeamsQuery } from "./schema";
import { createTeam, TeamError } from "./service";

export const teamRoutes = new Hono<AuthEnv>();

teamRoutes.use("*", async (context, next) => {
  context.header("Cache-Control", "no-store");
  await next();
});
teamRoutes.use("*", requireSession, requireRole("PARTICIPANT"));

async function respond<T>(
  context: Context<AuthEnv>,
  action: () => Promise<{ body: T; status: 200 | 201 }>,
) {
  try {
    const { body, status } = await action();
    return context.json(body, status);
  } catch (error) {
    if (error instanceof TeamError) {
      return apiError(context, error.status, error.code, error.message);
    }
    throw error;
  }
}

teamRoutes.post(
  "/",
  requireOrigin,
  validate("query", emptyTeamsQuery),
  validate("json", createTeamInput),
  (context) =>
    respond(context, async () => ({
      body: await createTeam(
        context.var.principal.userId,
        context.req.valid("json"),
      ),
      status: 201,
    })),
);
