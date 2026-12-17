import { isIP } from "node:net";
import { createMiddleware } from "hono/factory";
import { loadAuthEnv } from "../../lib/env";
import { trustedIpHeader } from "../../modules/auth/config";
import { resolveSession } from "../../modules/auth/service";
import { apiError } from "../errors";
import type { ApiEnv } from "./observability";

type Session = NonNullable<Awaited<ReturnType<typeof resolveSession>>>;

export type AuthEnv = ApiEnv & {
  Variables: {
    principal: { userId: string; role: Session["user"]["role"] };
    sessionExpiresAt: Date;
  };
};

function trustedClientIp(headers: Headers, trustProxy: boolean) {
  if (!trustProxy) return undefined;
  const ip = headers.get(trustedIpHeader);
  if (!ip || !/^[a-f0-9:.]+$/i.test(ip)) return undefined;
  const version = isIP(ip);
  if (version === 4) return ip;
  if (version === 6) return new URL(`http://[${ip}]`).hostname.slice(1, -1);
  return undefined;
}

export const clientAddress = createMiddleware<ApiEnv>((context, next) => {
  context.set(
    "clientIp",
    trustedClientIp(context.req.raw.headers, loadAuthEnv().AUTH_TRUST_PROXY),
  );
  return next();
});

export const requireSession = createMiddleware<AuthEnv>(
  async (context, next) => {
    const session = await resolveSession(context.req.raw.headers);
    if (!session) {
      return apiError(context, 401, "UNAUTHENTICATED", "Sign in to continue.");
    }
    if (session.user.status !== "ACTIVE") {
      return apiError(
        context,
        403,
        "ACCOUNT_SUSPENDED",
        "This account is suspended.",
      );
    }
    context.set("principal", {
      userId: session.user.id,
      role: session.user.role,
    });
    context.set("sessionExpiresAt", session.expiresAt);
    await next();
  },
);
