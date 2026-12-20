import { S3Client } from "@aws-sdk/client-s3";
import { loadRuntimeEnv } from "./env";

let client: S3Client | undefined;

export function getR2Client(env = loadRuntimeEnv()) {
  client ??= new S3Client({
    region: env.R2_ENDPOINT_URL ? "us-east-1" : "auto",
    endpoint:
      env.R2_ENDPOINT_URL ??
      `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    maxAttempts: 1,
  });
  return client;
}
