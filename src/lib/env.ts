import { z } from "zod";

const text = z.string().trim().min(1);
const positiveInteger = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.int().positive());
const httpUrl = z.url({ protocol: /^https?$/ });
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    schema.optional(),
  );

const databaseSchema = z.strictObject({
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  DATABASE_POOL_MAX: positiveInteger,
});

const authSchema = z.strictObject({
  NODE_ENV: z.enum(["development", "test", "production"]),
  BETTER_AUTH_SECRET: z.string().trim().min(32),
  BETTER_AUTH_URL: httpUrl.refine((value) => {
    const url = new URL(value);
    return url.href === `${url.origin}/`;
  }, "Expected a URL containing only the application origin."),
  AUTH_TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

type EnvSource = Record<string, string | undefined>;

const runtimeSchema = databaseSchema
  .extend({
    ...authSchema.shape,
    APP_URL: httpUrl,
    NEXT_PUBLIC_APP_URL: httpUrl,
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    CATALOGUE_CACHE_TTL_SECONDS: positiveInteger,
    R2_ACCOUNT_ID: optional(text),
    R2_ENDPOINT_URL: optional(httpUrl),
    R2_ACCESS_KEY_ID: text,
    R2_SECRET_ACCESS_KEY: text,
    R2_BUCKET_NAME: text,
    R2_PUBLIC_URL: optional(httpUrl),
    PRESIGNED_UPLOAD_TTL_SECONDS: positiveInteger.pipe(z.int().max(604800)),
    PRESIGNED_DOWNLOAD_TTL_SECONDS: positiveInteger,
    MAX_UPLOAD_SIZE_BYTES: positiveInteger.pipe(z.number().max(10485760)),
    SUBMISSION_DEADLINE_UTC: optional(z.iso.datetime()),
    AWS_REGION: text,
    AWS_ACCESS_KEY_ID: optional(text),
    AWS_SECRET_ACCESS_KEY: optional(text),
    SQS_ENDPOINT_URL: optional(httpUrl),
    SQS_FILE_SCAN_QUEUE_URL: httpUrl,
    SQS_EMAIL_QUEUE_URL: httpUrl,
    NOTIFICATION_PROVIDER_API_KEY: text,
    NOTIFICATION_FROM_EMAIL: z.email(),
    OTEL_EXPORTER_OTLP_ENDPOINT: optional(httpUrl),
    OTEL_SERVICE_NAME: text,
    SENTRY_DSN: optional(httpUrl),
    NEXT_PUBLIC_SENTRY_DSN: optional(httpUrl),
  })
  .refine((env) => env.R2_ENDPOINT_URL || env.R2_ACCOUNT_ID, {
    path: ["R2_ACCOUNT_ID"],
  })
  .refine(
    (env) =>
      Boolean(env.AWS_ACCESS_KEY_ID) === Boolean(env.AWS_SECRET_ACCESS_KEY),
    {
      path: ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"],
    },
  )
  .refine((env) => env.SQS_FILE_SCAN_QUEUE_URL !== env.SQS_EMAIL_QUEUE_URL, {
    path: ["SQS_EMAIL_QUEUE_URL"],
  });

function readEnv<T extends z.ZodRawShape>(
  schema: z.ZodObject<T>,
  source: EnvSource,
) {
  // Only project settings owned by the app. The host supplies unrelated variables.
  const settings = Object.fromEntries(
    Object.keys(schema.shape).map((key) => [key, source[key]]),
  );
  const result = schema.safeParse(settings);
  if (!result.success) {
    const keys = new Set(
      result.error.issues.flatMap(({ path }) => path.map(String)),
    );
    throw new Error(
      `Missing or invalid environment settings: ${[...keys].join(", ")}`,
    );
  }
  return result.data;
}

export function loadDatabaseEnv(source: EnvSource = process.env) {
  return readEnv(databaseSchema, source);
}

export function loadAuthEnv(source: EnvSource = process.env) {
  return readEnv(authSchema, source);
}

export function loadRuntimeEnv(source: EnvSource = process.env) {
  return readEnv(runtimeSchema, source);
}
