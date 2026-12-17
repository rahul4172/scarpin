import { z } from "zod";
import { getAuth } from "./config";
import { identitySchema } from "./schema";

const timestamp = z.union([z.date(), z.iso.datetime()]);

const authUserSchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  phone: z.string().nullish(),
  image: z.string().nullish(),
  emailVerified: z.boolean(),
  globalRole: identitySchema.shape.role,
  status: identitySchema.shape.status,
  createdAt: timestamp,
  updatedAt: timestamp,
});

const sessionResponse = z.strictObject({
  user: authUserSchema,
  session: z.strictObject({
    id: z.uuid(),
    userId: z.uuid(),
    token: z.string(),
    expiresAt: timestamp,
    ipAddress: z.string().nullish(),
    userAgent: z.string().nullish(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }),
});

function identity(user: z.output<typeof authUserSchema>) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.name,
    phone: user.phone ?? null,
    emailVerified: user.emailVerified,
    role: user.globalRole,
    status: user.status,
  };
}

export async function resolveSession(headers: Headers) {
  if (!headers.has("cookie")) return null;
  const result = await getAuth().api.getSession({ headers });
  if (!result) return null;
  const { user, session } = sessionResponse.parse(result);
  return {
    user: identity(user),
    expiresAt: new Date(session.expiresAt),
  };
}

const credentialResponse = z.strictObject({
  user: authUserSchema,
  token: z.string(),
  redirect: z.literal(false).optional(),
});
const signOutResponse = z.strictObject({ success: z.literal(true) });
const errorResponse = z.strictObject({
  code: z.string().optional(),
  message: z.string().optional(),
});

export async function credentialResult(response: Response) {
  const result = credentialResponse.parse(await response.json());
  return { user: identity(result.user) };
}

export async function authErrorCode(response: Response) {
  const result = errorResponse.safeParse(
    await response.json().catch(() => null),
  );
  return result.success ? result.data.code : undefined;
}

export async function confirmSignOut(response: Response, headers: Headers) {
  const result = signOutResponse.parse(await response.json());
  // Better Auth clears the cookie even if its database deletion failed.
  if (await resolveSession(headers))
    throw new Error("Session revocation failed.");
  return result;
}
