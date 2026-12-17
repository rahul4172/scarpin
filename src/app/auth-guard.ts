import { headers } from "next/headers";
import { forbidden, unauthorized } from "next/navigation";
import { cache } from "react";
import { resolveSession } from "../modules/auth/service";
import { type GlobalRole, hasRole } from "../server/middleware/rbac";

const readPageSession = cache(async () => resolveSession(await headers()));

export async function requirePageRole(role: GlobalRole) {
  const session = await readPageSession();
  if (!session) unauthorized();
  if (session.user.status !== "ACTIVE" || !hasRole(session.user.role, [role])) {
    forbidden();
  }
}
