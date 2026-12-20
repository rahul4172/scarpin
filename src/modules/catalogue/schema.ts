import { z } from "zod";

const positiveInteger = z
  .string()
  .regex(/^\d{1,5}$/)
  .transform(Number);
const pagination = {
  page: positiveInteger.pipe(z.int().min(1).max(10000)).optional().default(1),
  limit: positiveInteger.pipe(z.int().min(1).max(100)).optional().default(20),
};

export const domainsQuery = z.strictObject(pagination);
export const problemsQuery = z.strictObject({
  ...pagination,
  domainId: z.uuid().toLowerCase().optional(),
});
