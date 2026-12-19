import { z } from "zod";
import { accountStatus, globalRole } from "../../db/schema";

const email = z.string().trim().max(254).toLowerCase().pipe(z.email());
const password = z.string().min(1).max(128);

export const signInSchema = z.strictObject({ email, password });

export const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ().-]{5,30}$/)
    .optional(),
  password: password.min(8),
});

export const emptyAuthInput = z.strictObject({});

export const accountStatusSchema = z.enum(accountStatus.enumValues);

export const identitySchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  fullName: z.string(),
  phone: z.string().nullable(),
  emailVerified: z.boolean(),
  role: z.enum(globalRole.enumValues),
  status: accountStatusSchema,
});

export type Identity = z.infer<typeof identitySchema>;
