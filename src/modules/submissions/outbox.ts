import { SendMessageCommand } from "@aws-sdk/client-sqs";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "../../db";
import { fileScanOutbox, submissionFiles } from "../../db/schema";
import { loadRuntimeEnv } from "../../lib/env";
import { log } from "../../lib/logger";
import { getSqsClient } from "../../lib/sqs";
import { fileScanJob } from "./scan-job";

const messageResponse = z.object({ MessageId: z.string().min(1) });

export function configureFileScanQueue(env = loadRuntimeEnv()) {
  return { client: getSqsClient(env), queueUrl: env.SQS_FILE_SCAN_QUEUE_URL };
}

type DispatchOptions = {
  database?: ReturnType<typeof getDatabase>;
  queue?: ReturnType<typeof configureFileScanQueue>;
  signal?: AbortSignal;
};

export async function dispatchFileScan(
  fileId?: string,
  {
    database = getDatabase(),
    queue = configureFileScanQueue(),
    signal,
  }: DispatchOptions = {},
) {
  const timeout = AbortSignal.timeout(8000);
  const dispatchSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;

  return database.transactionWithSignal(dispatchSignal, async (tx) => {
    await tx.execute(sql`set local statement_timeout = '6s'`);
    const [row] = await tx
      .select({
        submissionId: submissionFiles.submissionId,
        fileId: fileScanOutbox.fileId,
        correlationId: fileScanOutbox.correlationId,
        traceparent: fileScanOutbox.traceparent,
      })
      .from(fileScanOutbox)
      .innerJoin(submissionFiles, eq(submissionFiles.id, fileScanOutbox.fileId))
      .where(
        and(
          isNull(fileScanOutbox.publishedAt),
          sql`${fileScanOutbox.nextAttemptAt} <= now()`,
          fileId ? eq(fileScanOutbox.fileId, fileId) : undefined,
        ),
      )
      .orderBy(asc(fileScanOutbox.nextAttemptAt), asc(fileScanOutbox.fileId))
      .limit(1)
      .for("update", { skipLocked: true, of: fileScanOutbox });
    if (!row) return false;

    // Hold only the outbox row lock during this bounded send. A crash before
    // commit leaves the row eligible and the next send keeps the same job ID.
    let sent = false;
    try {
      dispatchSignal.throwIfAborted();
      const job = fileScanJob.parse({
        version: 1,
        type: "file-scan",
        jobId: row.fileId,
        submissionId: row.submissionId,
        fileId: row.fileId,
        correlationId: row.correlationId,
        traceparent: row.traceparent ?? undefined,
      });
      const response = await queue.client.send(
        new SendMessageCommand({
          QueueUrl: queue.queueUrl,
          MessageBody: JSON.stringify(job),
        }),
        {
          abortSignal: AbortSignal.any([
            dispatchSignal,
            AbortSignal.timeout(4000),
          ]),
        },
      );
      messageResponse.parse(response);
      sent = true;
    } catch {
      dispatchSignal.throwIfAborted();
      log("error", "submissions.scan_dispatch_retry", {
        fileId: row.fileId,
        correlationId: row.correlationId,
      });
    }

    dispatchSignal.throwIfAborted();
    await tx
      .update(fileScanOutbox)
      .set(
        sent
          ? { publishedAt: sql`clock_timestamp()` }
          : { nextAttemptAt: sql`clock_timestamp() + interval '30 seconds'` },
      )
      .where(eq(fileScanOutbox.fileId, row.fileId));
    return true;
  });
}
