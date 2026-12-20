import { and, eq } from "drizzle-orm";
import type { getDatabase } from "../../db";
import { teamMembers, teams, users } from "../../db/schema";

type Database = ReturnType<typeof getDatabase>["db"];
export type TeamTransaction = Parameters<
  Parameters<Database["transaction"]>[0]
>[0];

export async function lockParticipant(tx: TeamTransaction, userId: string) {
  const [participant] = await tx
    .select({ status: users.status, role: users.globalRole })
    .from(users)
    .where(eq(users.id, userId))
    .for("no key update");
  return participant;
}

export async function findActiveMembership(
  tx: TeamTransaction,
  userId: string,
) {
  const [membership] = await tx
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(and(eq(teamMembers.userId, userId), eq(teams.status, "ACTIVE")))
    .limit(1);
  return membership;
}
