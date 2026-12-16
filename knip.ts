import { globSync, statSync } from "node:fs";
import type { KnipConfig } from "knip";

const config: KnipConfig = {
  entry: [
    "src/app/**/{page,layout,template,loading,error,global-error,not-found,default,route}.{ts,tsx}!",
    "src/workers/*.ts!",
    "src/db/schema.ts!",
    "src/db/seed.ts!",
    "drizzle.config.ts",
    "next.config.ts!",
  ],
  project: ["src/**/*.{ts,tsx}!", "*.config.ts", "next.config.ts!"],
  ignore: [".next/**", "next-env.d.ts"],
  // Empty source files reserve paths during scaffolding. Check them once they contain code.
  ignoreFiles: globSync("src/**/*.{ts,tsx}").filter(
    (file) => statSync(file).size === 0,
  ),
  // Dependencies reserved for the backend scaffold. Remove each exception when it is wired up.
  ignoreDependencies: [
    "@aws-sdk/client-s3",
    "@aws-sdk/client-sqs",
    "@aws-sdk/s3-request-presigner",
    "@opentelemetry/exporter-trace-otlp-http",
    "@opentelemetry/sdk-node",
    "@sentry/nextjs",
    "@sentry/node",
    "better-auth",
    "drizzle-orm",
    "hono",
    "pg",
    "redis",
  ],
  includeEntryExports: true,
  next: true,
  // The schema and config are explicit entries. Loading the config requires a database URL.
  drizzle: false,
};

export default config;
