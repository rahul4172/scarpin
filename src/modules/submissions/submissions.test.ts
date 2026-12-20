import { expect, test } from "bun:test";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { loadRuntimeEnv } from "../../lib/env";
import { getR2Client } from "../../lib/r2";
import { createApp } from "../../server/app";
import { uploadInput } from "./schema";
import { inspectUpload, signUpload } from "./storage";

test("the submission API requires a session before accepting metadata", async () => {
  const app = createApp();
  for (const path of [
    "/api/submissions/upload-url",
    "/api/submissions/complete",
  ]) {
    const response = await app.request(path, { method: "POST" });
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  }
});

test("the dispatcher exits at startup when the scan queue URL is invalid", async () => {
  const worker = Bun.spawn(
    [process.execPath, "src/workers/dispatch-file-scans.ts"],
    {
      env: { ...process.env, SQS_FILE_SCAN_QUEUE_URL: "invalid" },
      stderr: "pipe",
      stdout: "ignore",
      signal: AbortSignal.timeout(4000),
    },
  );
  const [exitCode, error] = await Promise.all([
    worker.exited,
    new Response(worker.stderr).text(),
  ]);
  expect(exitCode).toBe(1);
  expect(error).toContain("SQS_FILE_SCAN_QUEUE_URL");
});

test("validates extension, MIME, checksum and the 10 MiB ceiling", () => {
  const metadata = {
    teamId: crypto.randomUUID(),
    problemStatementId: crypto.randomUUID(),
    filename: "Slides.PPTX",
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    sizeBytes: 10485760,
    checksumSha256: "A".repeat(64),
  };
  expect(uploadInput.parse(metadata).checksumSha256).toBe("a".repeat(64));
  for (const invalid of [
    { filename: "Slides.PDF" },
    { filename: "../Slides.PPTX" },
    { mimeType: "application/octet-stream" },
    { sizeBytes: 10485761 },
    { checksumSha256: "invalid" },
  ]) {
    expect(uploadInput.safeParse({ ...metadata, ...invalid }).success).toBe(
      false,
    );
  }
});

test("the presigned PUT binds its MIME, size and create-only condition", async () => {
  const client = new S3Client({
    endpoint: "https://storage.example.invalid",
    region: "auto",
    forcePathStyle: true,
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const result = await signUpload(
    {
      objectKey: `submissions/${crypto.randomUUID()}/${crypto.randomUUID()}`,
      mimeType: "application/pdf",
      sizeBytes: 128,
      signingDate: new Date(),
      expiresIn: 60,
    },
    { client, bucket: "test-bucket" },
  );
  client.destroy();
  const signed = new URL(result.uploadUrl).searchParams;
  expect(signed.get("X-Amz-Expires")).toBe("60");
  expect(signed.get("X-Amz-SignedHeaders")?.split(";").sort()).toEqual([
    "content-length",
    "content-type",
    "host",
    "if-none-match",
  ]);
  expect(result.headers).toEqual({
    "Content-Type": "application/pdf",
    "If-None-Match": "*",
  });
});

test.skipIf(process.env.SCARPIN_SUBMISSIONS_TEST_STORAGE !== "1")(
  "the private bucket accepts a direct signed PUT and refuses an overwrite",
  async () => {
    const objectKey = `submissions/${crypto.randomUUID()}/${crypto.randomUUID()}`;
    const env = loadRuntimeEnv();
    const bytes = new Blob(["Direct upload fixture"], {
      type: "application/pdf",
    });
    const signed = await signUpload({
      objectKey,
      mimeType: bytes.type,
      sizeBytes: bytes.size,
      signingDate: new Date(),
      expiresIn: 60,
    });
    const put = (headers: Record<string, string>, body: Blob) =>
      fetch(signed.uploadUrl, {
        method: "PUT",
        headers,
        body,
        signal: AbortSignal.timeout(4000),
      });

    try {
      expect((await put({ "Content-Type": bytes.type }, bytes)).ok).toBe(false);
      expect(
        (await put(signed.headers, bytes.slice(0, bytes.size - 1))).ok,
      ).toBe(false);
      expect(await inspectUpload(objectKey)).toBeNull();
      expect((await put(signed.headers, bytes)).ok).toBe(true);
      const metadata = await inspectUpload(objectKey);
      expect(metadata).toMatchObject({
        ContentLength: bytes.size,
        ContentType: bytes.type,
      });
      expect((await put(signed.headers, bytes)).status).toBe(412);
      expect((await inspectUpload(objectKey))?.ETag).toBe(metadata?.ETag);
    } finally {
      await getR2Client(env).send(
        new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: objectKey }),
        {
          abortSignal: AbortSignal.timeout(4000),
        },
      );
    }
  },
  30_000,
);
