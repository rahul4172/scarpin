import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { and, asc, eq, isNull, notExists, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { submissionFiles, submissionUploads } from "../db/schema";
import { loadRuntimeEnv } from "../lib/env";
import { log } from "../lib/logger";
import { getR2Client } from "../lib/r2";

const database = getDatabase();
const env = loadRuntimeEnv();
let removed = 0;

try {
  for (; removed < 50; removed++) {
    const deleted = await database.db.transaction(async (tx) => {
      const [intent] = await tx
        .select({ objectKey: submissionUploads.objectKey })
        .from(submissionUploads)
        .where(
          and(
            isNull(submissionUploads.consumedAt),
            sql`${submissionUploads.expiresAt} < now() - interval '24 hours'`,
            notExists(
              tx
                .select({ id: submissionFiles.id })
                .from(submissionFiles)
                .where(
                  eq(submissionFiles.objectKey, submissionUploads.objectKey),
                ),
            ),
          ),
        )
        .orderBy(
          asc(submissionUploads.expiresAt),
          asc(submissionUploads.objectKey),
        )
        .limit(1)
        .for("update", { skipLocked: true });
      if (!intent) return false;

      await getR2Client(env).send(
        new DeleteObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: intent.objectKey,
        }),
        { abortSignal: AbortSignal.timeout(4000) },
      );
      await tx
        .delete(submissionUploads)
        .where(eq(submissionUploads.objectKey, intent.objectKey));
      return true;
    });
    if (!deleted) break;
  }
  log("info", "submissions.upload_cleanup_completed", { removed });
} catch {
  log("error", "submissions.upload_cleanup_failed", { removed });
  process.exitCode = 1;
} finally {
  await database.close();
}
