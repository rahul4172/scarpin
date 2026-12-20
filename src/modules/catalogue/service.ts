import { and, asc, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDatabase } from "../../db";
import { domains, problemStatements } from "../../db/schema";
import { cachedList } from "./cache";
import {
  domainPage,
  type domainsQuery,
  problemPage,
  type problemsQuery,
} from "./schema";

function pageOf<Item>(rows: Item[], page: number, limit: number) {
  return {
    items: rows.slice(0, limit),
    page,
    limit,
    hasMore: rows.length > limit,
  };
}

export async function listDomains({
  page,
  limit,
}: z.output<typeof domainsQuery>) {
  return cachedList(["domains", page, limit], domainPage, async () => {
    const rows = await getDatabase()
      .db.select({
        id: domains.id,
        name: domains.name,
        slug: domains.slug,
        description: domains.description,
      })
      .from(domains)
      .where(eq(domains.isPublished, true))
      .orderBy(asc(domains.createdAt), asc(domains.id))
      .limit(limit + 1)
      .offset((page - 1) * limit);
    return pageOf(rows, page, limit);
  });
}

export async function listProblems({
  page,
  limit,
  domainId,
}: z.output<typeof problemsQuery>) {
  return cachedList(
    ["problems", domainId ?? null, page, limit],
    problemPage,
    async () => {
      const rows = await getDatabase()
        .db.select({
          id: problemStatements.id,
          domainId: problemStatements.domainId,
          title: problemStatements.title,
          description: problemStatements.description,
          referenceCode: problemStatements.referenceCode,
        })
        .from(problemStatements)
        .innerJoin(domains, eq(problemStatements.domainId, domains.id))
        .where(
          and(
            eq(problemStatements.isPublished, true),
            eq(domains.isPublished, true),
            domainId ? eq(problemStatements.domainId, domainId) : undefined,
          ),
        )
        .orderBy(asc(problemStatements.createdAt), asc(problemStatements.id))
        .limit(limit + 1)
        .offset((page - 1) * limit);
      return pageOf(rows, page, limit);
    },
  );
}
