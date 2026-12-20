import { z } from "zod";

const id = z.uuid().toLowerCase();

export const catalogueId = z.strictObject({ id });
export const emptyAdminQuery = z.strictObject({});

export const createDomainInput = z.strictObject({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(96)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().min(1).max(5000),
});

export const createProblemInput = z.strictObject({
  domainId: id,
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(5000),
  referenceCode: z.string().trim().min(1).max(64),
});

export const updateDomainInput = createDomainInput
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Supply at least one field to update.",
  );
export const updateProblemInput = createProblemInput
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Supply at least one field to update.",
  );

export const publicationInput = z.strictObject({ isPublished: z.boolean() });
