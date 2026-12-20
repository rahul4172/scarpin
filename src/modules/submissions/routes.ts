import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { log } from "../../lib/logger";
import { apiError } from "../../server/errors";
import { type AuthEnv, requireSession } from "../../server/middleware/auth";
import { requireOrigin } from "../../server/middleware/origin";
import { rateLimit } from "../../server/middleware/rate-limit";
import { requireRole } from "../../server/middleware/rbac";
import { validate } from "../../server/middleware/validate";
import { dispatchFileScan } from "./outbox";
import {
  completeInput,
  emptySubmissionQuery,
  submissionStatusQuery,
  uploadInput,
} from "./schema";
import {
  completeSubmission,
  getSubmissionStatus,
  issueUpload,
  SubmissionError,
} from "./service";

export const submissionRoutes = new Hono<AuthEnv>();

submissionRoutes.use("*", async (context, next) => {
  context.header("Cache-Control", "no-store");
  await next();
});
submissionRoutes.use("*", requireSession, requireRole("PARTICIPANT"));

const limitSubmissionMutations = rateLimit({
  namespace: "submission-mutations",
  limit: 20,
  windowMs: 60_000,
  identify: (context) => context.get("principal")?.userId,
});

const metadataBody = bodyLimit({
  maxSize: 64 * 1024,
  onError: (context) =>
    apiError(
      context,
      413,
      "METADATA_TOO_LARGE",
      "Only submission metadata is accepted.",
    ),
});

async function respond<T>(
  context: Context<AuthEnv>,
  operation: () => Promise<{ body: T; status: 200 | 202 }>,
) {
  try {
    const { body, status } = await operation();
    return context.json(body, status);
  } catch (error) {
    if (error instanceof SubmissionError) {
      return apiError(context, error.status, error.code, error.message);
    }
    throw error;
  }
}

submissionRoutes.post(
  "/upload-url",
  requireOrigin,
  metadataBody,
  validate("query", emptySubmissionQuery),
  validate("json", uploadInput),
  limitSubmissionMutations,
  (context) =>
    respond(context, async () => ({
      body: await issueUpload(
        context.var.principal.userId,
        context.req.valid("json"),
      ),
      status: 200,
    })),
);

submissionRoutes.post(
  "/complete",
  requireOrigin,
  metadataBody,
  validate("query", emptySubmissionQuery),
  validate("json", completeInput),
  limitSubmissionMutations,
  (context) =>
    respond(context, async () => {
      const { submission, created } = await completeSubmission(
        context.var.principal.userId,
        context.req.valid("json"),
        context.var.requestId,
      );
      await dispatchFileScan(submission.fileId).catch(() => {
        log("error", "submissions.scan_dispatch_unavailable", {
          fileId: submission.fileId,
          correlationId: context.var.requestId,
        });
      });
      return { body: submission, status: created ? 202 : 200 };
    }),
);

submissionRoutes.get(
  "/status",
  validate("query", submissionStatusQuery),
  (context) =>
    respond(context, async () => ({
      body: await getSubmissionStatus(
        context.var.principal.userId,
        context.req.valid("query").teamId,
      ),
      status: 200,
    })),
);
