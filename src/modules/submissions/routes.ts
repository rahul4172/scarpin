import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { apiError } from "../../server/errors";
import { type AuthEnv, requireSession } from "../../server/middleware/auth";
import { requireOrigin } from "../../server/middleware/origin";
import { requireRole } from "../../server/middleware/rbac";
import { validate } from "../../server/middleware/validate";
import { emptySubmissionQuery, uploadInput } from "./schema";
import { issueUpload, SubmissionError } from "./service";

export const submissionRoutes = new Hono<AuthEnv>();

submissionRoutes.use("*", async (context, next) => {
  context.header("Cache-Control", "no-store");
  await next();
});
submissionRoutes.use("*", requireSession, requireRole("PARTICIPANT"));

const metadataBody = bodyLimit({
  maxSize: 32 * 1024,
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
  status: 200 | 201 | 202,
  operation: () => Promise<T>,
) {
  try {
    return context.json(await operation(), status);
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
  (context) =>
    respond(context, 200, () =>
      issueUpload(context.var.principal.userId, context.req.valid("json")),
    ),
);
