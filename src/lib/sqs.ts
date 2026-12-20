import { SQSClient } from "@aws-sdk/client-sqs";
import { loadRuntimeEnv } from "./env";

let client: SQSClient | undefined;

export function getSqsClient(env = loadRuntimeEnv()) {
  client ??= new SQSClient({
    region: env.AWS_REGION,
    endpoint: env.SQS_ENDPOINT_URL,
    credentials:
      env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
        ? {
            accessKeyId: env.AWS_ACCESS_KEY_ID,
            secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
          }
        : undefined,
    maxAttempts: 1,
  });
  return client;
}
