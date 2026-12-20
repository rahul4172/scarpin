import { randomUUID } from "node:crypto";
import { propagation, context as otelContext } from "@opentelemetry/api";
import { and, asc, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDatabase } from "../../db";
import {
  domains,
  fileScanOutbox,
  problemStatements,
  submissionFiles,
  submissions,
  submissionUploads,
  teamMembers,
  teams,
} from "../../db/schema";
import { loadRuntimeEnv } from "../../lib/env";
import {
  findMembership,
  lockParticipant,
  type TeamTransaction,
} from "../teams/repository";
import { fileScanJob } from "./scan-job";
import type { completeInput, uploadInput } from "./schema";
import { inspectUpload, signUpload } from "./storage";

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
  INVALID_UPLOAD: {
    status: 404,
    message: "Upload intent not found for this team.",
  },
  UPLOAD_EXPIRED: { status: 409, message: "The upload intent has expired." },
  UPLOAD_NOT_FOUND: {
    status: 409,
    message: "Upload the file before completing the submission.",
  },
  UPLOAD_METADATA_MISMATCH: {
    status: 409,
    message: "The uploaded file does not match its declared metadata.",
  },
  STORAGE_UNAVAILABLE: {
    status: 503,
    message: "Submission storage is temporarily unavailable.",
  },
  TEAM_MEMBERSHIP_REQUIRED: {
    status: 403,
    message: "Active team membership is required.",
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

const statusFields = {
  submissionId: submissions.id,
  fileId: submissionFiles.id,
  status: submissions.status,
  scanStatus: submissionFiles.scanStatus,
};

type Completion = z.output<typeof completeInput>;

async function completionState(
  tx: TeamTransaction,
  userId: string,
  input: Completion,
  deadline: string | undefined,
) {
  const team = await requireLeader(tx, userId, input.teamId);
  const [existing] = await tx
    .select({ ...statusFields, objectKey: submissionFiles.objectKey })
    .from(submissions)
    .leftJoin(submissionFiles, eq(submissionFiles.submissionId, submissions.id))
    .where(eq(submissions.teamId, input.teamId))
    .orderBy(asc(submissionFiles.id))
    .limit(1);
  if (existing && existing.objectKey !== input.objectKey) {
    throw new SubmissionError("SUBMISSION_EXISTS");
  }

  const [intent] = await tx
    .select()
    .from(submissionUploads)
    .where(
      and(
        eq(submissionUploads.objectKey, input.objectKey),
        eq(submissionUploads.teamId, input.teamId),
        eq(submissionUploads.leaderUserId, userId),
      ),
    )
    .for("update");
  if (!intent) throw new SubmissionError("INVALID_UPLOAD");

  if (existing && intent.consumedAt && existing.fileId) {
    return {
      kind: "replay",
      submission: {
        submissionId: existing.submissionId,
        fileId: existing.fileId,
        status: existing.status,
        scanStatus: existing.scanStatus,
      },
    } as const;
  }
  if (existing || intent.consumedAt)
    throw new SubmissionError("SUBMISSION_EXISTS");

  await requireProblem(tx, team.domainId, intent.problemStatementId);
  const now = Date.now();
  requireOpenDeadline(deadline, now);
  if (now >= intent.expiresAt.getTime())
    throw new SubmissionError("UPLOAD_EXPIRED");
  return { kind: "pending", intent } as const;
}

export async function completeSubmission(
  userId: string,
  input: Completion,
  correlationId: string,
) {
  const db = getDatabase().db;
  const env = loadRuntimeEnv();
  const initial = await db.transaction((tx) =>
    completionState(tx, userId, input, env.SUBMISSION_DEADLINE_UTC),
  );
  if (initial.kind === "replay")
    return { submission: initial.submission, created: false };

  const object = await inspectUpload(initial.intent.objectKey).catch(() => {
    throw new SubmissionError("STORAGE_UNAVAILABLE");
  });
  if (!object) throw new SubmissionError("UPLOAD_NOT_FOUND");

  // Storage I/O stays outside the transaction. Recheck all write conditions after it returns.
  return db.transaction(async (tx) => {
    const state = await completionState(
      tx,
      userId,
      input,
      env.SUBMISSION_DEADLINE_UTC,
    );
    if (state.kind === "replay")
      return { submission: state.submission, created: false };
    const { intent } = state;
    if (
      object.ContentLength !== intent.sizeBytes ||
      object.ContentType !== intent.mimeType ||
      object.ContentLength > env.MAX_UPLOAD_SIZE_BYTES
    ) {
      throw new SubmissionError("UPLOAD_METADATA_MISMATCH");
    }

    const [submission] = await tx
      .insert(submissions)
      .values({
        teamId: input.teamId,
        problemStatementId: intent.problemStatementId,
        projectTitle: input.projectTitle,
        abstract: input.abstract,
        description: input.description,
        status: "PENDING_SCAN",
      })
      .returning({ submissionId: submissions.id, status: submissions.status });
    const [file] = await tx
      .insert(submissionFiles)
      .values({
        submissionId: submission.submissionId,
        objectKey: intent.objectKey,
        objectEtag: object.ETag,
        originalFilename: intent.originalFilename,
        mimeType: intent.mimeType,
        sizeBytes: BigInt(intent.sizeBytes),
        checksumSha256: intent.checksumSha256,
        scanStatus: "PENDING_SCAN",
        uploadedAt: object.LastModified,
      })
      .returning({
        fileId: submissionFiles.id,
        scanStatus: submissionFiles.scanStatus,
      });
    await tx
      .update(submissionUploads)
      .set({ consumedAt: new Date() })
      .where(eq(submissionUploads.objectKey, intent.objectKey));
    const carrier: Record<string, string> = {};
    propagation.inject(otelContext.active(), carrier);
    const traceparent = fileScanJob.shape.traceparent.safeParse(
      carrier.traceparent,
    );
    await tx.insert(fileScanOutbox).values({
      fileId: file.fileId,
      correlationId,
      traceparent: traceparent.success ? traceparent.data : undefined,
    });
    return { submission: { ...submission, ...file }, created: true };
  });
}

export async function getSubmissionStatus(userId: string, teamId: string) {
  const [row] = await getDatabase()
    .db.select(statusFields)
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .leftJoin(submissions, eq(submissions.teamId, teams.id))
    .leftJoin(submissionFiles, eq(submissionFiles.submissionId, submissions.id))
    .where(
      and(
        eq(teamMembers.userId, userId),
        eq(teams.id, teamId),
        eq(teams.status, "ACTIVE"),
      ),
    )
    .orderBy(asc(submissionFiles.id))
    .limit(1);
  if (!row) throw new SubmissionError("TEAM_MEMBERSHIP_REQUIRED");
  return { submission: row.submissionId ? row : null };
}
