import { z } from "zod";

export const fileScanJob = z
  .strictObject({
    version: z.literal(1),
    type: z.literal("file-scan"),
    jobId: z.uuid(),
    submissionId: z.uuid(),
    fileId: z.uuid(),
    correlationId: z.uuid(),
    traceparent: z
      .string()
      .regex(/^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/)
      .optional(),
  })
  .refine((job) => job.jobId === job.fileId, {
    path: ["jobId"],
    message: "The job ID must match the file ID.",
  });
