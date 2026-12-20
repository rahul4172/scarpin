import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDatabase } from "../../db";
import { domains, teamMembers, teams } from "../../db/schema";
import {
  addMember,
  countMembers,
  findActiveMembership,
  findMembership,
  findRoster,
  lockParticipant,
  lockTeam,
  type TeamTransaction,
} from "./repository";
import type { createTeamInput } from "./schema";

const outcomes = {
  FORBIDDEN: {
    status: 403,
    message: "Only active participants can change team membership.",
  },
  DOMAIN_NOT_FOUND: { status: 404, message: "Published domain not found." },
  ACTIVE_TEAM_EXISTS: {
    status: 409,
    message: "You already belong to an active team.",
  },
  INVALID_INVITE: { status: 404, message: "Team invitation is invalid." },
  TEAM_FULL: { status: 409, message: "This team already has four members." },
} as const;

export class TeamError extends Error {
  readonly status;

  constructor(readonly code: keyof typeof outcomes) {
    super(outcomes[code].message);
    this.status = outcomes[code].status;
  }
}

async function requireLockedParticipant(tx: TeamTransaction, userId: string) {
  // Membership writers lock the participant before looking up or locking a team.
  const participant = await lockParticipant(tx, userId);
  if (participant?.status !== "ACTIVE" || participant.role !== "PARTICIPANT") {
    throw new TeamError("FORBIDDEN");
  }
}

export function createTeam(
  userId: string,
  input: z.output<typeof createTeamInput>,
) {
  return getDatabase().db.transaction(async (tx) => {
    await requireLockedParticipant(tx, userId);
    if (await findActiveMembership(tx, userId)) {
      throw new TeamError("ACTIVE_TEAM_EXISTS");
    }

    const [domain] = await tx
      .select({ id: domains.id })
      .from(domains)
      .where(
        and(eq(domains.id, input.domain_id), eq(domains.isPublished, true)),
      )
      .for("share");
    if (!domain) throw new TeamError("DOMAIN_NOT_FOUND");

    const [team] = await tx
      .insert(teams)
      .values({
        name: input.name,
        domainId: domain.id,
        leaderUserId: userId,
        inviteCode: randomBytes(24).toString("base64url"),
      })
      .returning({ team_id: teams.id, invite_code: teams.inviteCode });

    // The new team row is owned by this transaction until both inserts commit.
    await tx
      .insert(teamMembers)
      .values({ teamId: team.team_id, userId, teamRole: "LEADER" });
    return team;
  });
}

function matchesInvite(expected: string, supplied: string) {
  const stored = Buffer.from(expected);
  const candidate = Buffer.from(supplied);
  return (
    stored.length === candidate.length && timingSafeEqual(stored, candidate)
  );
}

export function acceptTeamInvite(
  userId: string,
  teamId: string,
  inviteCode: string,
) {
  return getDatabase().db.transaction(async (tx) => {
    await requireLockedParticipant(tx, userId);
    const team = await lockTeam(tx, teamId);
    if (
      team?.status !== "ACTIVE" ||
      !matchesInvite(team.inviteCode, inviteCode)
    ) {
      throw new TeamError("INVALID_INVITE");
    }

    const existing = await findMembership(tx, teamId, userId);
    if (existing) return { membership: existing, created: false };

    if (await findActiveMembership(tx, userId)) {
      throw new TeamError("ACTIVE_TEAM_EXISTS");
    }
    if ((await countMembers(tx, teamId)) >= 4) {
      throw new TeamError("TEAM_FULL");
    }

    const membership = await addMember(tx, teamId, userId);
    return { membership, created: true };
  });
}

export async function getTeamRoster(userId: string) {
  const rows = await findRoster(getDatabase().db, userId);
  const first = rows[0];
  if (!first) return { team: null };

  return {
    team: {
      ...first.team,
      ...(first.inviteCode !== null && { invite_code: first.inviteCode }),
      members: rows.map(({ member }) => member),
    },
  };
}
