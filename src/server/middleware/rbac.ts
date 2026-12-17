import { createMiddleware } from "hono/factory";
import type { Identity } from "../../modules/auth/schema";
import { apiError } from "../errors";
import type { AuthEnv } from "./auth";

export type GlobalRole = Identity["role"];

export function hasRole(role: GlobalRole, allowedRoles: readonly GlobalRole[]) {
  return allowedRoles.includes(role);
}

/** @public Apply after requireSession and before resource-level authorization. */
export function requireRole(...allowedRoles: [GlobalRole, ...GlobalRole[]]) {
  return createMiddleware<AuthEnv>(async (context, next) => {
    const principal = context.var.principal;
    if (!principal) {
      return apiError(context, 401, "UNAUTHENTICATED", "Sign in to continue.");
    }
    if (!hasRole(principal.role, allowedRoles)) {
      return apiError(
        context,
        403,
        "FORBIDDEN",
        "You do not have access to this resource.",
      );
    }
    await next();
  });
}
