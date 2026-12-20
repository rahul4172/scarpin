import { and, asc, count, eq, sql } from "drizzle-orm";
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

function activeMembership(db: Database | TeamTransaction, userId: string) {
  return db
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(and(eq(teamMembers.userId, userId), eq(teams.status, "ACTIVE")))
    .orderBy(asc(teamMembers.joinedAt), asc(teamMembers.id))
    .limit(1);
}

export async function findActiveMembership(
  tx: TeamTransaction,
  userId: string,
) {
  const [membership] = await activeMembership(tx, userId);
  return membership;
}

export async function lockTeam(tx: TeamTransaction, teamId: string) {
  const [team] = await tx
    .select({ status: teams.status, inviteCode: teams.inviteCode })
    .from(teams)
    .where(eq(teams.id, teamId))
    .for("update");
  return team;
}

const membershipFields = {
  team_id: teamMembers.teamId,
  user_id: teamMembers.userId,
  team_role: teamMembers.teamRole,
  joined_at: teamMembers.joinedAt,
};

export async function findMembership(
  tx: TeamTransaction,
  teamId: string,
  userId: string,
) {
  const [membership] = await tx
    .select(membershipFields)
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)));
  return membership;
}

export async function countMembers(tx: TeamTransaction, teamId: string) {
  const [result] = await tx
    .select({ total: count() })
    .from(teamMembers)
    .where(eq(teamMembers.teamId, teamId));
  return result.total;
}

export async function addMember(
  tx: TeamTransaction,
  teamId: string,
  userId: string,
) {
  const [membership] = await tx
    .insert(teamMembers)
    .values({ teamId, userId, teamRole: "MEMBER" })
    .returning(membershipFields);
  return membership;
}

export function findRoster(db: Database, userId: string) {
  const ownMembership = activeMembership(db, userId).as("own_membership");

  return db
    .select({
      team: {
        team_id: teams.id,
        name: teams.name,
        domain_id: teams.domainId,
        leader_user_id: teams.leaderUserId,
      },
      inviteCode: sql<
        string | null
      >`case when ${teams.leaderUserId} = ${userId} then ${teams.inviteCode} end`,
      member: {
        user_id: teamMembers.userId,
        full_name: users.fullName,
        team_role: teamMembers.teamRole,
        joined_at: teamMembers.joinedAt,
      },
    })
    .from(ownMembership)
    .innerJoin(teams, eq(teams.id, ownMembership.teamId))
    .innerJoin(teamMembers, eq(teamMembers.teamId, teams.id))
    .innerJoin(users, eq(users.id, teamMembers.userId))
    .orderBy(asc(teamMembers.joinedAt), asc(teamMembers.id));
}
