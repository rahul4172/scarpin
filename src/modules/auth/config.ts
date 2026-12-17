import { APIError, betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { z } from "zod";
import { getDatabase } from "../../db";
import {
  authAccounts,
  authSessions,
  authVerifications,
  users,
} from "../../db/schema";
import { loadAuthEnv } from "../../lib/env";
import { accountStatusSchema } from "./schema";

const verificationTimestamp = {
  id: "verification-timestamp",
  schema: {
    user: {
      fields: {
        emailVerified: {
          type: "boolean",
          fieldName: "emailVerifiedAt",
          required: true,
          input: false,
          defaultValue: false,
          transform: {
            input: (verified) => (verified === true ? new Date() : null),
            output: (value) => value instanceof Date,
          },
        },
      },
    },
  },
} satisfies BetterAuthPlugin;

export const authBasePath = "/api/auth";
export const trustedIpHeader = "x-innofusion-client-ip";
const sessionAccountSchema = z.object({ status: accountStatusSchema });

function configureAuth() {
  const env = loadAuthEnv();
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: authBasePath,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(env.BETTER_AUTH_URL).origin],
    database: drizzleAdapter(getDatabase().db, {
      provider: "pg",
      transaction: true,
      schema: {
        user: users,
        account: authAccounts,
        session: authSessions,
        verification: authVerifications,
      },
    }),
    emailAndPassword: { enabled: true, autoSignIn: true },
    session: {
      expiresIn: 7 * 24 * 60 * 60,
      cookieCache: { enabled: false },
      disableSessionRefresh: true,
    },
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies:
        env.NODE_ENV === "production" ||
        new URL(env.BETTER_AUTH_URL).protocol === "https:",
      disableOriginCheck: false,
      ipAddress: {
        ipAddressHeaders: [trustedIpHeader],
        disableIpTracking: !env.AUTH_TRUST_PROXY,
      },
    },
    // Hono applies the shared Redis rate limiter using validated identities.
    rateLimit: { enabled: false },
    // Library diagnostics can include submitted addresses or database values.
    logger: { disabled: true },
    user: {
      fields: { name: "fullName" },
      additionalFields: {
        phone: { type: "string", required: false },
        globalRole: {
          type: "string",
          input: false,
          defaultValue: "PARTICIPANT",
        },
        status: { type: "string", input: false, defaultValue: "ACTIVE" },
      },
    },
    plugins: [verificationTimestamp],
    databaseHooks: {
      session: {
        create: {
          async before(session, context) {
            // The internal adapter uses the current transaction during registration.
            const user = await context?.context.internalAdapter.findUserById(
              session.userId,
            );
            const account = sessionAccountSchema.safeParse(user);
            if (!account.success || account.data.status !== "ACTIVE") {
              throw APIError.fromStatus("FORBIDDEN", {
                code: "ACCOUNT_SUSPENDED",
              });
            }
          },
        },
      },
    },
  });
}

let auth: ReturnType<typeof configureAuth> | undefined;

export function getAuth() {
  auth ??= configureAuth();
  return auth;
}
