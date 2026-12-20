import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { loadRuntimeEnv } from "../../lib/env";
import { getR2Client } from "../../lib/r2";

type UploadSignature = {
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  signingDate: Date;
  expiresIn: number;
};

export async function signUpload(input: UploadSignature) {
  const env = loadRuntimeEnv();
  const uploadUrl = await getSignedUrl(
    getR2Client(env),
    new PutObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: input.objectKey,
      ContentType: input.mimeType,
      ContentLength: input.sizeBytes,
      IfNoneMatch: "*",
    }),
    {
      expiresIn: input.expiresIn,
      signingDate: input.signingDate,
      signableHeaders: new Set([
        "content-type",
        "content-length",
        "if-none-match",
      ]),
    },
  );
  return {
    uploadUrl,
    objectKey: input.objectKey,
    // A browser supplies Content-Length automatically when the body is a File.
    headers: { "Content-Type": input.mimeType, "If-None-Match": "*" },
  };
}
