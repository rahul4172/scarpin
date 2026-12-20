import { expect, spyOn, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import {
  HeadObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, openDatabase } from "../../db";
import {
  domains,
  fileScanOutbox,
  problemStatements,
  submissionFiles,
  submissions,
  submissionUploads,
  teamMembers,
  teams,
  users,
} from "../../db/schema";
import { loadAuthEnv } from "../../lib/env";
import { createApp } from "../../server/app";
import { getAuth } from "../auth/config";
import { dispatchFileScan } from "./outbox";
import { fileScanJob } from "./scan-job";

const signedUpload = z.strictObject({
  uploadUrl: z.url(),
  objectKey: z.string(),
  headers: z.object({
    "Content-Type": z.literal("application/pdf"),
    "If-None-Match": z.literal("*"),
  }),
});
const statusResponse = z.strictObject({
  submissionId: z.uuid(),
  fileId: z.uuid(),
  status: z.literal("PENDING_SCAN"),
  scanStatus: z.literal("PENDING_SCAN"),
});

test.skipIf(process.env.SCARPIN_SUBMISSIONS_TEST_DB !== "1")(
  "submission API commits one file and reliably hands off a stable scan job",
  async () => {
    const { db, close } = getDatabase();
    const app = createApp();
    const oldDeadline = process.env.SUBMISSION_DEADLINE_UTC;
    const origin = new URL(loadAuthEnv().BETTER_AUTH_URL).origin;
    const userIds: string[] = [];
    const teamId = randomUUID();
    const domainId = randomUUID();
    const problemId = randomUUID();
    const metadata = {
      teamId,
      problemStatementId: problemId,
      filename: "Project.pdf",
      mimeType: "application/pdf",
      sizeBytes: 64,
      checksumSha256: "a".repeat(64),
    };
    const jobs: z.infer<typeof fileScanJob>[] = [];
    const stored = {
      ContentLength: metadata.sizeBytes,
      ContentType: metadata.mimeType,
      ETag: '"fixture-etag"',
      LastModified: new Date(),
    };
    let objectMissing = false;
    let crossDeadline = false;
    let queueDown = true;
    const realNow = Date.now;
    const clock = spyOn(Date, "now").mockImplementation(realNow);
    const storage = spyOn(S3Client.prototype, "send").mockImplementation(
      async (command: unknown) => {
        if (!(command instanceof HeadObjectCommand))
          throw new Error("Unexpected storage operation.");
        expect(command.input.Key).toMatch(
          new RegExp(`^submissions/${teamId}/`),
        );
        if (objectMissing) {
          throw new S3ServiceException({
            name: "NotFound",
            $fault: "client",
            $metadata: { httpStatusCode: 404 },
          });
        }
        if (crossDeadline)
          clock.mockImplementation(() => realNow() + 7_200_000);
        return { ...stored };
      },
    );
    const queue = spyOn(SQSClient.prototype, "send").mockImplementation(
      async (command: unknown) => {
        if (!(command instanceof SendMessageCommand))
          throw new Error("Unexpected queue operation.");
        const job = fileScanJob.parse(
          JSON.parse(command.input.MessageBody ?? ""),
        );
        jobs.push(job);
        if (queueDown) throw new Error("Simulated lost queue response.");
        return { MessageId: randomUUID() };
      },
    );

    async function participant(name: string) {
      const response = await getAuth().handler(
        new Request(new URL("/api/auth/sign-up/email", origin), {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({
            name,
            email: `submission-${randomUUID()}@example.com`,
            password: randomUUID(),
          }),
        }),
      );
      expect(response.ok).toBe(true);
      const { user } = z
        .object({ user: z.object({ id: z.uuid() }) })
        .parse(await response.json());
      userIds.push(user.id);
      const cookie = response.headers
        .getSetCookie()
        .find((value) => value.includes(".session_token="))
        ?.split(";")[0];
      if (!cookie) throw new Error("The fixture session cookie is missing.");
      return { id: user.id, cookie };
    }

    function call(path: string, cookie: string, body?: object) {
      return app.request(new URL(`/api/submissions/${path}`, origin), {
        method: body ? "POST" : "GET",
        headers: {
          Cookie: cookie,
          ...(body && { "Content-Type": "application/json", Origin: origin }),
        },
        body: body && JSON.stringify(body),
      });
    }

    function complete(cookie: string, objectKey: string) {
      return call("complete", cookie, {
        teamId,
        objectKey,
        projectTitle: "Test project",
        abstract: "Test abstract",
        description: "Test description",
      });
    }

    async function expectError(
      response: Response,
      status: number,
      code: string,
    ) {
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ error: { code } });
    }

    try {
      process.env.SUBMISSION_DEADLINE_UTC = new Date(
        realNow() + 3_600_000,
      ).toISOString();
      const leader = await participant("Submission leader");
      const member = await participant("Submission teammate");
      const outsider = await participant("Outside the team");
      await db.insert(domains).values({
        id: domainId,
        name: "Upload fixture",
        slug: domainId,
        description: "Fixture",
        isPublished: true,
      });
      await db.insert(problemStatements).values({
        id: problemId,
        domainId,
        title: "Problem",
        description: "Fixture",
        referenceCode: problemId,
        isPublished: true,
      });
      await db.insert(teams).values({
        id: teamId,
        name: "Submitters",
        inviteCode: randomUUID(),
        leaderUserId: leader.id,
        domainId,
      });
      await db.insert(teamMembers).values([
        { teamId, userId: leader.id, teamRole: "LEADER" },
        { teamId, userId: member.id, teamRole: "MEMBER" },
      ]);

      await expectError(
        await call("upload-url", member.cookie, metadata),
        403,
        "TEAM_LEADER_REQUIRED",
      );
      await expectError(
        await call("upload-url", leader.cookie, {
          ...metadata,
          problemStatementId: randomUUID(),
        }),
        404,
        "PROBLEM_NOT_AVAILABLE",
      );
      const issued = await call("upload-url", leader.cookie, metadata);
      expect(issued.status).toBe(200);
      expect(issued.headers.get("Cache-Control")).toBe("no-store");
      const first = signedUpload.parse(await issued.json());
      const second = signedUpload.parse(
        await (await call("upload-url", leader.cookie, metadata)).json(),
      );
      expect(first.objectKey).not.toBe(second.objectKey);

      await expectError(
        await complete(member.cookie, first.objectKey),
        403,
        "TEAM_LEADER_REQUIRED",
      );
      await expectError(
        await complete(leader.cookie, `submissions/${teamId}/${randomUUID()}`),
        404,
        "INVALID_UPLOAD",
      );
      expect(storage).not.toHaveBeenCalled();
      objectMissing = true;
      await expectError(
        await complete(leader.cookie, first.objectKey),
        409,
        "UPLOAD_NOT_FOUND",
      );
      objectMissing = false;
      stored.ContentLength++;
      await expectError(
        await complete(leader.cookie, first.objectKey),
        409,
        "UPLOAD_METADATA_MISMATCH",
      );
      stored.ContentLength = metadata.sizeBytes;

      crossDeadline = true;
      await expectError(
        await complete(leader.cookie, first.objectKey),
        409,
        "SUBMISSION_DEADLINE_PASSED",
      );
      crossDeadline = false;
      clock.mockImplementation(realNow);
      expect(jobs).toHaveLength(0);

      await db.execute(sql`alter table file_scan_outbox add constraint test_reject_new_scan_job
        check (published_at is not null) not valid`);
      try {
        await expectError(
          await complete(leader.cookie, first.objectKey),
          500,
          "INTERNAL_ERROR",
        );
        expect(
          await db
            .select()
            .from(submissions)
            .where(eq(submissions.teamId, teamId)),
        ).toHaveLength(0);
        expect(
          await db
            .select()
            .from(submissionFiles)
            .where(eq(submissionFiles.objectKey, first.objectKey)),
        ).toHaveLength(0);
        expect(jobs).toHaveLength(0);
      } finally {
        await db.execute(
          sql`alter table file_scan_outbox drop constraint test_reject_new_scan_job`,
        );
      }

      const attempts = await Promise.all([
        complete(leader.cookie, first.objectKey),
        complete(leader.cookie, second.objectKey),
      ]);
      expect(attempts.map(({ status }) => status).sort()).toEqual([202, 409]);
      const winner = attempts[0].status === 202 ? 0 : 1;
      const winningKey = winner === 0 ? first.objectKey : second.objectKey;
      const response = statusResponse.parse(await attempts[winner].json());
      await expectError(attempts[1 - winner], 409, "SUBMISSION_EXISTS");
      expect(jobs).toHaveLength(1);
      const [file] = await db
        .select()
        .from(submissionFiles)
        .where(eq(submissionFiles.id, response.fileId));
      expect(file).toMatchObject({
        submissionId: response.submissionId,
        objectKey: winningKey,
        objectEtag: stored.ETag,
        sizeBytes: BigInt(metadata.sizeBytes),
      });
      const [outbox] = await db
        .select()
        .from(fileScanOutbox)
        .where(eq(fileScanOutbox.fileId, response.fileId));
      expect(outbox.publishedAt).toBeNull();
      expect(await dispatchFileScan(response.fileId)).toBe(false);

      queueDown = false;
      await db
        .update(fileScanOutbox)
        .set({ nextAttemptAt: new Date(0) })
        .where(eq(fileScanOutbox.fileId, response.fileId));
      const retries = await Promise.all([
        dispatchFileScan(response.fileId),
        dispatchFileScan(response.fileId),
      ]);
      expect(retries.sort()).toEqual([false, true]);
      expect(jobs).toHaveLength(2);
      expect(jobs[1]).toEqual(jobs[0]);

      process.env.SUBMISSION_DEADLINE_UTC = new Date(0).toISOString();
      const replay = await complete(leader.cookie, winningKey);
      expect(replay.status).toBe(200);
      expect(await replay.json()).toEqual(response);
      expect(jobs).toHaveLength(2);
      await expectError(
        await call("upload-url", leader.cookie, metadata),
        409,
        "SUBMISSION_EXISTS",
      );
      expect(
        await (await call(`status?teamId=${teamId}`, member.cookie)).json(),
      ).toEqual({ submission: response });
      await expectError(
        await call(`status?teamId=${teamId}`, outsider.cookie),
        403,
        "TEAM_MEMBERSHIP_REQUIRED",
      );

      // Both mutations use one budget per authenticated user. The member has a
      // separate budget even though both users share the same ingress address.
      for (let request = 0; request < 20; request++) {
        await expectError(
          await call("upload-url", outsider.cookie, metadata),
          403,
          "TEAM_LEADER_REQUIRED",
        );
      }
      const limited = await call("upload-url", outsider.cookie, metadata);
      expect(limited.headers.get("Retry-After")).toMatch(/^\d+$/);
      await expectError(limited, 429, "RATE_LIMIT_EXCEEDED");
      await expectError(
        await complete(outsider.cookie, winningKey),
        429,
        "RATE_LIMIT_EXCEEDED",
      );
      await expectError(
        await complete(member.cookie, winningKey),
        403,
        "TEAM_LEADER_REQUIRED",
      );
    } finally {
      clock.mockRestore();
      storage.mockRestore();
      queue.mockRestore();
      if (oldDeadline === undefined) delete process.env.SUBMISSION_DEADLINE_UTC;
      else process.env.SUBMISSION_DEADLINE_UTC = oldDeadline;
      try {
        const fileIds = db
          .select({ id: submissionFiles.id })
          .from(submissionFiles)
          .innerJoin(
            submissions,
            eq(submissions.id, submissionFiles.submissionId),
          )
          .where(eq(submissions.teamId, teamId));
        await db
          .delete(fileScanOutbox)
          .where(inArray(fileScanOutbox.fileId, fileIds));
        await db
          .delete(submissionFiles)
          .where(inArray(submissionFiles.id, fileIds));
        await db.delete(submissions).where(eq(submissions.teamId, teamId));
        await db
          .delete(submissionUploads)
          .where(eq(submissionUploads.teamId, teamId));
        await db.delete(teamMembers).where(eq(teamMembers.teamId, teamId));
        await db.delete(teams).where(eq(teams.id, teamId));
        await db
          .delete(problemStatements)
          .where(eq(problemStatements.id, problemId));
        await db.delete(domains).where(eq(domains.id, domainId));
        await db.delete(users).where(inArray(users.id, userIds));
      } finally {
        await close();
      }
    }
  },
  30_000,
);

test.skipIf(process.env.SCARPIN_SUBMISSIONS_TEST_DB !== "1")(
  "stopping the dispatcher interrupts a PostgreSQL query waiting on a lock",
  async () => {
    const database = openDatabase();
    const locker = openDatabase();
    const acquired = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const stop = new AbortController();
    const holdingLock = locker.db.transaction(async (tx) => {
      await tx.execute(
        sql`lock table file_scan_outbox in access exclusive mode`,
      );
      acquired.resolve();
      await release.promise;
    });

    try {
      await Promise.race([acquired.promise, holdingLock]);
      const work = dispatchFileScan(undefined, {
        database,
        signal: stop.signal,
      }).then(
        () => "completed",
        () => "interrupted",
      );

      let blocked = false;
      for (let check = 0; check < 100 && !blocked; check++) {
        const result = await locker.db.execute<{ blocked: boolean }>(sql`
          select exists (
            select 1 from pg_stat_activity
              where pid <> pg_backend_pid() and wait_event_type = 'Lock'
                and query like 'select % from "file_scan_outbox"%'
          ) as blocked
        `);
        blocked = result.rows[0].blocked;
        if (!blocked) await delay(20);
      }
      expect(blocked).toBe(true);
      stop.abort();
      expect(
        await Promise.race([work, delay(2000, "timed out", { ref: false })]),
      ).toBe("interrupted");
    } finally {
      stop.abort();
      release.resolve();
      await Promise.all([holdingLock, database.close(), locker.close()]);
    }
  },
  10_000,
);
