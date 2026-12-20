import { z } from "zod";

const formats = {
  "application/pdf": ".pdf",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    ".pptx",
} as const;

const uuid = z.uuid().toLowerCase();
export const emptySubmissionQuery = z.strictObject({});
export const uploadInput = z
  .strictObject({
    teamId: uuid,
    problemStatementId: uuid,
    filename: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .refine(
        (value) => !/[/\\\p{Cc}]/u.test(value),
        "Expected a file name without path separators or control characters.",
      ),
    mimeType: z.enum(Object.keys(formats) as (keyof typeof formats)[]),
    sizeBytes: z.int().min(1).max(10485760),
    checksumSha256: z
      .string()
      .regex(/^[a-fA-F0-9]{64}$/)
      .toLowerCase(),
  })
  .refine(
    (value) =>
      value.filename.length > formats[value.mimeType].length &&
      value.filename.toLowerCase().endsWith(formats[value.mimeType]),
    { path: ["filename"], message: "File extension must match the MIME type." },
  );
