import { type Context, Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { loadAuthEnv } from "../../lib/env";
import { apiError } from "../../server/errors";
import { clientAddress, requireSession } from "../../server/middleware/auth";
import type { ApiEnv } from "../../server/middleware/observability";
import { rateLimit } from "../../server/middleware/rate-limit";
import { validate } from "../../server/middleware/validate";
import { authBasePath, getAuth, trustedIpHeader } from "./config";
import { emptyAuthInput, signInSchema, signUpSchema } from "./schema";
import { authErrorCode, confirmSignOut, credentialResult } from "./service";

const authRoutes = new Hono<ApiEnv>();

const requireOrigin = createMiddleware<ApiEnv>(async (context, next) => {
  const expectedOrigin = new URL(loadAuthEnv().BETTER_AUTH_URL).origin;
  if (context.req.header("origin") !== expectedOrigin) {
    return apiError(
      context,
      403,
      "INVALID_ORIGIN",
      "The request origin is not authorized.",
    );
  }
  return next();
});

const limitClient = rateLimit({
  namespace: "auth-client",
  limit: 60,
  windowMs: 60_000,
  identify: (context) => context.get("clientIp") ?? "unattributed",
});

type CredentialInput = { out: { json: { email: string } } };

const limitEmail = createMiddleware<ApiEnv, string, CredentialInput>(
  (context, next) =>
    rateLimit({
      namespace: "auth-email",
      limit: 10,
      windowMs: 15 * 60_000,
      identify: () => context.req.valid("json").email,
    })(context, next),
);

type MutationPath = "/sign-up/email" | "/sign-in/email" | "/sign-out";

async function authMutation(
  context: Context<ApiEnv>,
  path: MutationPath,
  body: object,
) {
  const headers = new Headers(context.req.raw.headers);
  headers.delete(trustedIpHeader);
  if (context.var.clientIp) headers.set(trustedIpHeader, context.var.clientIp);
  headers.set("Content-Type", "application/json");
  headers.delete("Content-Length");

  const baseURL = loadAuthEnv().BETTER_AUTH_URL;
  const request = new Request(new URL(`${authBasePath}${path}`, baseURL), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const response = await getAuth().handler(request);
  if (!response.ok) {
    const code = await authErrorCode(response);
    if (code === "ACCOUNT_SUSPENDED") {
      return apiError(context, 403, code, "This account is suspended.");
    }
    if (code === "INVALID_EMAIL_OR_PASSWORD") {
      return apiError(
        context,
        401,
        "INVALID_CREDENTIALS",
        "The email or password is incorrect.",
      );
    }
    if (code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      return apiError(
        context,
        409,
        "EMAIL_ALREADY_REGISTERED",
        "An account already uses this email.",
      );
    }
    if (response.status === 403) {
      return apiError(
        context,
        403,
        "FORBIDDEN",
        "This authentication request was denied.",
      );
    }
    throw new Error("Better Auth could not complete the request.");
  }

  const data =
    path === "/sign-out"
      ? await confirmSignOut(response, headers)
      : await credentialResult(response);
  for (const cookie of response.headers.getSetCookie()) {
    context.header("Set-Cookie", cookie, { append: true });
  }
  return context.json(data, path === "/sign-up/email" ? 201 : 200);
}

authRoutes.use("*", async (context, next) => {
  context.header("Cache-Control", "no-store");
  await next();
});

authRoutes.post(
  "/sign-up",
  requireOrigin,
  clientAddress,
  limitClient,
  validate("query", emptyAuthInput),
  validate("json", signUpSchema),
  limitEmail,
  (context) => {
    const { fullName, ...input } = context.req.valid("json");
    return authMutation(context, "/sign-up/email", {
      ...input,
      name: fullName,
    });
  },
);

authRoutes.post(
  "/sign-in",
  requireOrigin,
  clientAddress,
  limitClient,
  validate("query", emptyAuthInput),
  validate("json", signInSchema),
  limitEmail,
  (context) =>
    authMutation(context, "/sign-in/email", context.req.valid("json")),
);

authRoutes.post(
  "/sign-out",
  requireOrigin,
  validate("query", emptyAuthInput),
  validate("json", emptyAuthInput),
  (context) => authMutation(context, "/sign-out", {}),
);

authRoutes.get(
  "/get-session",
  clientAddress,
  requireSession,
  validate("query", emptyAuthInput),
  (context) =>
    context.json({
      principal: context.var.principal,
      expiresAt: context.var.sessionExpiresAt,
    }),
);

export { authRoutes };
