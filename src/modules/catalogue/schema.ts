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

function listPage<Item extends z.ZodType>(item: Item) {
  return z.strictObject({
    items: z.array(item).max(100),
    page: z.int().min(1).max(10000),
    limit: z.int().min(1).max(100),
    hasMore: z.boolean(),
  });
}

export const domainPage = listPage(
  z.strictObject({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    description: z.string(),
  }),
);

export const problemPage = listPage(
  z.strictObject({
    id: z.uuid(),
    domainId: z.uuid(),
    title: z.string(),
    description: z.string(),
    referenceCode: z.string(),
  }),
);
