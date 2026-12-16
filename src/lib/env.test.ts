import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { loadDatabaseEnv, loadRuntimeEnv } from "./env";

const example = parseEnv(
  readFileSync(new URL("../../.env.example", import.meta.url), "utf8"),
);

test("loads the example environment without external services", () => {
  const env = loadRuntimeEnv({ ...example, UNRELATED_HOST_SETTING: "ignored" });

  expect(env.MAX_UPLOAD_SIZE_BYTES).toBe(10485760);
  expect(env.SENTRY_DSN).toBeUndefined();
});

test("reports missing or malformed settings without echoing supplied values", () => {
  expect(() =>
    loadRuntimeEnv({
      ...example,
      DATABASE_URL: undefined,
      BETTER_AUTH_SECRET: "raw-secret",
      DATABASE_POOL_MAX: "1.5",
    }),
  ).toThrow(
    /^Missing or invalid environment settings: DATABASE_URL, DATABASE_POOL_MAX, BETTER_AUTH_SECRET$/,
  );
});

test("requires a storage endpoint or a Cloudflare R2 account", () => {
  expect(() => loadRuntimeEnv({ ...example, R2_ENDPOINT_URL: "" })).toThrow(
    /R2_ACCOUNT_ID/,
  );
});

test("keeps database configuration independent of runtime services", () => {
  expect(
    loadDatabaseEnv({
      DATABASE_URL: example.DATABASE_URL,
      DATABASE_POOL_MAX: example.DATABASE_POOL_MAX,
    }),
  ).toEqual({
    DATABASE_URL:
      "postgresql://innofusion:innofusion-local@127.0.0.1:5432/innofusion",
    DATABASE_POOL_MAX: 10,
  });
});
