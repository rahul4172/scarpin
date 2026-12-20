import { auditLogs } from "../../db/schema";
import type { CatalogueTransaction } from "../catalogue/cache";

export type AdminActor = { userId: string; ipAddress?: string };
type CatalogueEntity = "domain" | "problem_statement";
type CatalogueAction =
  | "catalogue.create"
  | "catalogue.update"
  | "catalogue.publish"
  | "catalogue.unpublish";

export async function auditCatalogue(
  tx: CatalogueTransaction,
  actor: AdminActor,
  action: CatalogueAction,
  entityType: CatalogueEntity,
  entityId: string,
  metadata: Record<string, unknown> = {},
) {
  await tx.insert(auditLogs).values({
    actorUserId: actor.userId,
    ipAddress: actor.ipAddress,
    action,
    entityType,
    entityId,
    metadata,
  });
}
