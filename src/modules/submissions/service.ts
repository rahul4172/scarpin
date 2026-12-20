import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDatabase } from "../../db";
import {
  domains,
  problemStatements,
  submissions,
  submissionUploads,
  teams,
} from "../../db/schema";
import { loadRuntimeEnv } from "../../lib/env";
import {
  findMembership,
  lockParticipant,
  type TeamTransaction,
} from "../teams/repository";
import type { uploadInput } from "./schema";
import { signUpload } from "./storage";

const outcomes = {
  TEAM_LEADER_REQUIRED: {
    status: 403,
    message: "An active team leader is required.",
  },
  PROBLEM_NOT_AVAILABLE: {
    status: 404,
    message: "The problem is unavailable for this team.",
  },
  SUBMISSION_EXISTS: {
    status: 409,
    message: "This team already has a submission.",
  },
  SUBMISSION_DEADLINE_PASSED: {
    status: 409,
    message: "The submission deadline has passed.",
  },
  SUBMISSION_DEADLINE_UNCONFIGURED: {
    status: 503,
    message: "Submissions are not open.",
  },
  FILE_TOO_LARGE: {
    status: 400,
    message: "The file exceeds the upload limit.",
  },
} as const;

export class SubmissionError extends Error {
  readonly status;

  constructor(readonly code: keyof typeof outcomes) {
    super(outcomes[code].message);
    this.status = outcomes[code].status;
  }
}

async function requireLeader(
  tx: TeamTransaction,
  userId: string,
  teamId: string,
) {
  // Use the teams lock order so membership and submission writes agree.
  const participant = await lockParticipant(tx, userId);
  if (participant?.status !== "ACTIVE" || participant.role !== "PARTICIPANT") {
    throw new SubmissionError("TEAM_LEADER_REQUIRED");
  }
  const [team] = await tx
    .select({
      domainId: teams.domainId,
      leaderUserId: teams.leaderUserId,
      status: teams.status,
    })
    .from(teams)
    .where(eq(teams.id, teamId))
    .for("update");
  if (team?.status !== "ACTIVE" || team.leaderUserId !== userId) {
    throw new SubmissionError("TEAM_LEADER_REQUIRED");
  }
  const membership = await findMembership(tx, teamId, userId);
  if (membership?.team_role !== "LEADER") {
    throw new SubmissionError("TEAM_LEADER_REQUIRED");
  }
  return team;
}

async function requireProblem(
  tx: TeamTransaction,
  domainId: string,
  problemStatementId: string,
) {
  const [problem] = await tx
    .select({ id: problemStatements.id })
    .from(problemStatements)
    .innerJoin(domains, eq(domains.id, problemStatements.domainId))
    .where(
      and(
        eq(problemStatements.id, problemStatementId),
        eq(domains.id, domainId),
        eq(domains.isPublished, true),
        eq(problemStatements.isPublished, true),
      ),
    )
    .for("share");
  if (!problem) throw new SubmissionError("PROBLEM_NOT_AVAILABLE");
}

function requireOpenDeadline(deadline: string | undefined, now: number) {
  if (!deadline) throw new SubmissionError("SUBMISSION_DEADLINE_UNCONFIGURED");
  const cutoff = Date.parse(deadline);
  if (now >= cutoff) throw new SubmissionError("SUBMISSION_DEADLINE_PASSED");
  return cutoff;
}

export async function issueUpload(
  userId: string,
  input: z.output<typeof uploadInput>,
) {
  const env = loadRuntimeEnv();
  const intent = await getDatabase().db.transaction(async (tx) => {
    const team = await requireLeader(tx, userId, input.teamId);
    const [existing] = await tx
      .select({ id: submissions.id })
      .from(submissions)
      .where(eq(submissions.teamId, input.teamId));
    if (existing) throw new SubmissionError("SUBMISSION_EXISTS");
    if (input.sizeBytes > env.MAX_UPLOAD_SIZE_BYTES)
      throw new SubmissionError("FILE_TOO_LARGE");
    await requireProblem(tx, team.domainId, input.problemStatementId);

    const now = Date.now();
    const deadline = requireOpenDeadline(env.SUBMISSION_DEADLINE_UTC, now);
    const expiresIn = Math.min(
      env.PRESIGNED_UPLOAD_TTL_SECONDS,
      Math.floor((deadline - now) / 1000),
    );
    if (expiresIn < 1) throw new SubmissionError("SUBMISSION_DEADLINE_PASSED");
    const objectKey = `submissions/${input.teamId}/${randomUUID()}`;
    await tx.insert(submissionUploads).values({
      objectKey,
      teamId: input.teamId,
      leaderUserId: userId,
      problemStatementId: input.problemStatementId,
      originalFilename: input.filename,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256,
      expiresAt: new Date(now + expiresIn * 1000),
    });
    return {
      objectKey,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      signingDate: new Date(now),
      expiresIn,
    };
  });
  return signUpload(intent);
}
