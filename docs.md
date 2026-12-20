# InnoFusion development infrastructure

## Run on the Ubuntu server

Run the commands in this section in a shell on the Ubuntu development server. The stack uses PostgreSQL 17, Redis 7, MinIO for S3-compatible object storage, and LocalStack for SQS. Compose binds the dependency ports to `127.0.0.1` on that server.

### Prerequisites

Install Git, Node.js 22, Bun 1.4.5, Just, Docker Engine with the Compose v2 plugin, and curl. The server user needs access to the Docker daemon. Follow [Docker's Ubuntu installation guide](https://docs.docker.com/engine/install/ubuntu/) for Engine and Compose.

```bash
git --version
node --version
bun --version
just --version
docker version
docker compose version
curl --version
```

### Set up the checkout

Clone the repository on Ubuntu. To test issue #3 before it merges, run `git switch feat/3-better-auth-sessions-rbac` after the branch is pushed. The clone checks out `main` by default.

```bash
git clone https://github.com/y4sh-codes/scarpin.git
cd scarpin
umask 077
just setup
```

`just setup` installs the locked dependencies and copies `.env.example` to `.env` if one does not exist. For an existing checkout, compare the two files and merge new settings into `.env`, keeping your environment-specific values private. Restrict access with `chmod 600 .env`.

The example provides loopback development settings. Its PostgreSQL URL matches the Compose user, password, and database. `R2_ENDPOINT_URL` selects local MinIO, and `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` must match the Compose storage settings. To configure Cloudflare R2 for a separate deployment, supply `R2_ACCOUNT_ID` and clear the local endpoint override. Keep the submission bucket private. Use your deployment's own credentials and set a random `BETTER_AUTH_SECRET` before exposing the app. You can generate the secret with `openssl rand -hex 32`. The example notification API key is a placeholder for a future provider integration.

### Start dependencies and prepare PostgreSQL

```bash
docker compose --env-file .env config --quiet
just docker-up
docker compose ps
just db-migrate
just db-seed
```

`just docker-up` waits for PostgreSQL, Redis, MinIO, and LocalStack to report healthy. It then creates the MinIO bucket and the `file-scan` and `email` queues. The setup commands can be rerun. MinIO images are digest-pinned [mirrors of the Community Edition releases](https://github.com/netvark/minio-docker-build). LocalStack uses [path-style SQS URLs](https://docs.localstack.cloud/aws/services/sqs/#queue-urls) so the application can connect over the Ubuntu server's loopback address.

`just db-migrate` applies the checked-in migrations. Use `just db-generate` when making intentional edits to the Drizzle schema. Use `just db-push` only against a disposable development database.

### Verify the stack and the migration

```bash
docker compose exec -T redis redis-cli ping
docker compose exec -T localstack awslocal sqs list-queues
curl -fsS http://127.0.0.1:9000/minio/health/ready
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:9000/innofusion-dev
docker compose exec -T postgres psql -U innofusion -d innofusion -c '\dt public.*'
docker compose exec -T postgres psql -U innofusion -d innofusion -c '\dT public.*'
docker compose exec -T postgres psql -U innofusion -d innofusion -c "
  SELECT contype, count(*)
  FROM pg_constraint
  WHERE connamespace = 'public'::regnamespace
  GROUP BY contype
  ORDER BY contype;
"
```

Expect Redis to return `PONG`, both SQS URLs to appear, and MinIO to return HTTP `403` for anonymous bucket listing. Substitute the configured bucket if you changed `R2_BUCKET_NAME`. With all migrations applied, the database has fifteen public tables, eight enums, fifteen primary keys, nineteen foreign keys, ten unique constraints, and two check constraints.

To check seed repeatability, run `just db-seed` twice and confirm each fixture appears once:

```bash
just db-seed
just db-seed
docker compose exec -T postgres psql -U innofusion -d innofusion -c "
  SELECT d.slug, p.reference_code, d.is_published AS domain_published,
    p.is_published AS problem_published, count(*)
  FROM problem_statements p
  JOIN domains d ON d.id = p.domain_id
  WHERE p.reference_code IN ('EXAMPLE-SUS-01', 'EXAMPLE-SUS-02', 'EXAMPLE-CIVIC-01')
  GROUP BY d.slug, p.reference_code, d.is_published, p.is_published
  ORDER BY p.reference_code;
"
```

The seed inserts two example domains and three problem statements. It uses stable IDs in one transaction so reruns don't duplicate rows or overwrite any edits.

### Verify and run the web application

```bash
just ci
bun run dev --hostname 127.0.0.1
```

Use `curl -f http://127.0.0.1:3000/` from a second server shell to verify the landing page. Press Ctrl+C to stop the development process. To serve the bundle built by `just ci`, run `NODE_ENV=production bun run start --hostname 127.0.0.1`.

To verify missing settings fail fast, start the built app with an empty database URL on a separate port. It should exit with an error naming `DATABASE_URL`:

```bash
NODE_ENV=production DATABASE_URL='' bun run start --hostname 127.0.0.1 --port 3001
```

The five checks in `just ci` are lint, typecheck, Knip, tests, and build. The GitHub pull request workflow runs the same five recipes.

### Verify the Hono API

Keep the Next.js process running and use a second Ubuntu shell to make these requests:

```bash
curl -i http://127.0.0.1:3000/api/health
curl -i 'http://127.0.0.1:3000/api/health?unexpected=1'
curl -i http://127.0.0.1:3000/api/missing
```

Expect `200` with `{"status":"ok","dependencies":{"database":"up","redis":"up"}}`, a structured `400` with code `VALIDATION_ERROR`, and a `404` with code `NOT_FOUND`, respectively. Each response has a server-generated `X-Request-ID`. Look for the matching `requestId` in the Next.js process output.

On a disposable development stack, stop and restart Redis to verify that health reports each dependency separately:

```bash
docker compose stop redis
curl -i http://127.0.0.1:3000/api/health
docker compose up -d --wait redis
curl -i http://127.0.0.1:3000/api/health
```

The first request should return `503` with `error.details.database: "up"` and `error.details.redis: "down"`. The second should return `200`. Use the same sequence with the `postgres` service to verify the inverse result.

### Verify the Redis rate limiter

The limiter is installed per route so feature modules can choose a quota and a verified user or trusted client identity. On authenticated routes, resolve the session before applying its per-user limit. For anonymous routes, configure the trusted reverse-proxy boundary before deriving the identity from forwarding headers. The health probe is available independently of the limiter so it can report a Redis outage.

Run this in the checkout on Ubuntu with Redis healthy. It executes the real Redis script through an in-process Hono route and uses a temporary quota key that expires:

```bash
bun --env-file=.env -e '
  import { randomUUID } from "node:crypto";
  import assert from "node:assert/strict";
  import { Hono } from "hono";
  import { rateLimit } from "./src/server/middleware/rate-limit";

  const id = randomUUID();
  const app = new Hono().get("/", rateLimit({
    namespace: "ubuntu-smoke",
    limit: 2,
    windowMs: 5000,
    identify: () => id,
  }), (context) => context.text("ok"));
  const responses = await Promise.all([app.request("/"), app.request("/"), app.request("/")]);
  const statuses = responses.map((response) => response.status).sort();
  assert.deepEqual(statuses, [200, 200, 429]);
  const limited = responses.find((response) => response.status === 429);
  const retryAfter = Number(limited.headers.get("Retry-After"));
  assert.ok(retryAfter >= 1 && retryAfter <= 5);
  await Bun.sleep(retryAfter * 1000 + 100);
  assert.equal((await app.request("/")).status, 200);
  console.log("Rate limit, Retry-After, and window recovery verified.");
  process.exit(0);
'
```

Rate-limited requests return `503 RATE_LIMIT_UNAVAILABLE` when the API cannot confirm a quota decision. The API uses a monotonic time budget and samples Redis server time for each decision deadline. The Lua script checks that deadline before charging quota. The API and Redis hosts can have different wall-clock times. If Redis admits a request but the reply is lost, that admission can still count until its sliding window expires.

### Verify OpenTelemetry and Sentry

Set `OTEL_EXPORTER_OTLP_ENDPOINT` to an OTLP/HTTP collector base URL in `.env`. The app appends `/v1/traces`. Set `OTEL_SERVICE_NAME` to the name you want in your trace backend. Leave the endpoint blank to disable trace export.

If you need a temporary collector on Ubuntu, use this command sequence. The collector port is published on Ubuntu loopback. [OpenTelemetry Docker guide](https://opentelemetry.io/docs/collector/install/docker/)

```bash
collector_config=$(mktemp -d)
cat > "$collector_config/config.yaml" <<'YAML'
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318
exporters:
  debug:
    verbosity: detailed
service:
  pipelines:
    traces:
      receivers: [otlp]
      exporters: [debug]
YAML
chmod 755 "$collector_config"
chmod 644 "$collector_config/config.yaml"
docker run --rm -d --name innofusion-otel \
  -p 127.0.0.1:4318:4318 \
  -v "$collector_config/config.yaml:/etc/otelcol/config.yaml:ro" \
  otel/opentelemetry-collector:0.167.0
```

Stop the existing Next.js process. In the server shell, start it with the collector endpoint:

```bash
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318 bun run dev --hostname 127.0.0.1
```

From a second shell, request health and follow the collector output. API spans export in batches. On a graceful stop, the signal handler flushes queued spans and Next.js can wait up to 15 seconds for a pending export. A stalled exporter can leave spans undelivered when that wait expires. Match the response's `X-Request-ID` to the log's `requestId` and the span's `request.id`.

```bash
curl -i http://127.0.0.1:3000/api/health
docker logs -f innofusion-otel
```

For Sentry, put the development project's DSN in `SENTRY_DSN` in `.env`. Restart Next.js after editing the environment. Run the following standalone smoke check to send one deliberate error from an in-process route. This keeps the smoke route out of the running server.

```bash
NEXT_RUNTIME=nodejs bun --env-file=.env -e '
  import assert from "node:assert/strict";
  import { isEnabled, flush } from "@sentry/node";
  import { register } from "./src/instrumentation";
  import { createApp } from "./src/server/app";

  await register();
  assert.ok(isEnabled(), "Set SENTRY_DSN in .env");
  const app = createApp();
  app.get("/smoke", () => { throw new Error("Ubuntu Sentry smoke test"); });
  const response = await app.request("/api/smoke");
  assert.equal(response.status, 500);
  assert.ok(await flush(5000), "Sentry flush timed out");
  console.log("Look for request_id in the development Sentry project:", response.headers.get("X-Request-ID"));
'
```

Confirm the event in Sentry using the printed `request_id` tag. If tracing is enabled, the request log and Sentry event also carry the trace ID. Sentry captures a stack with a generic error message. Leave `SENTRY_DSN` blank when you want only structured logs and any configured traces. Stop the temporary collector with `docker stop innofusion-otel`.

### Stop or diagnose the stack

```bash
docker compose ps
docker compose logs --tail=100 postgres redis minio localstack
just docker-down
```

`just docker-down` preserves the PostgreSQL and MinIO volumes. Redis data and LocalStack queues are ephemeral in this stack. Rerun `just docker-up` to recreate the local queues. If a dependency port is occupied, use a different host-side port in Compose and update its corresponding URL in `.env`. When changing LocalStack's published port, also update `LOCALSTACK_HOST` and both queue URLs.

## API middleware

`src/app/api/[[...route]]/route.ts` forwards Next.js requests to the Hono app in `src/server/app.ts`. Register feature routers from their owning modules. Pass `"param"`, `"query"`, or `"json"` and a strict Zod schema to `validate`, then read the parsed output from `context.req.valid(...)`. Errors use `{ error: { code, message, details } }`. Validation details include the input target and an array of issues with field paths, codes, and messages.

Request logging runs before feature middleware, so rejected requests have the same request ID in their response headers and diagnostics. Logs and spans use the route template and exclude incoming headers, query strings, payloads, and raw error messages. Unexpected Hono errors go through the API error handler. Next.js has a separate request-error hook for failures outside the API adapter.

## Core schema decisions

The ten core tables and their relationships follow the [core data model](docs/architecture/InnoFusion%204.0%20%E2%80%94%20Core%20PostgreSQL%20Data%20Model.png). The first migration uses UUID primary keys generated by PostgreSQL, timezone-aware timestamps, and foreign keys with PostgreSQL's default `NO ACTION` behavior. Services update `updated_at` with their state changes. Required columns are non-null. `users.phone`, `users.email_verified_at`, `submissions.submitted_at`, and `audit_logs.ip_address` allow null because those values can be absent. A submission receives `submitted_at` when its file has passed scanning.

| Enum | Values | Initial value |
| --- | --- | --- |
| Global role | `PARTICIPANT`, `EVALUATOR`, `ADMIN` | `PARTICIPANT` |
| Account status | `ACTIVE`, `SUSPENDED` | `ACTIVE` |
| Team status | `ACTIVE`, `INACTIVE` | `ACTIVE` |
| Team role | `LEADER`, `MEMBER` | Explicit at insert |
| Submission status | `PENDING_SCAN`, `SUBMITTED`, `REJECTED`, `EVALUATED` | `PENDING_SCAN` |
| Scan status | `PENDING_SCAN`, `CLEAN`, `REJECTED` | `PENDING_SCAN` |
| Assignment status | `ASSIGNED`, `COMPLETED`, `REVOKED` | `ASSIGNED` |
| Recommendation | `ACCEPT`, `REJECT` | Explicit at insert |

The enum labels are initial schema choices where the diagrams leave them open. Evaluation scores use PostgreSQL `decimal` with unconstrained precision and scale until scoring policy is defined. The file table checks that stored sizes are between 1 and 10,485,760 bytes. Team capacity is enforced by the team service's parent-row lock protocol when membership writes are implemented. The migration adds a PostgreSQL trigger to reject updates, deletes, and truncation of audit records. Audit metadata defaults to an empty object. The audit actor references `users.id`, and the audited entity ID is polymorphic.

### Catalogue indexes

The catalogue adds B-tree indexes on `domains (is_published, created_at, id)` and on `problem_statements` for both `(is_published, created_at, id)` and `(domain_id, is_published, created_at, id)`. These indexes extend the core data model to support the public list ordering after the equality filters. Apply them with `just db-migrate` before deploying the catalogue code. The index builds permit reads and block writes to their tables until the migration commits.

### Submission upload state

`submission_uploads` extends the core schema with short-lived upload intents. Each server-generated object key is bound to a team, its leader, the selected problem, and the declared file metadata. Completion marks the intent as consumed in the same transaction as the submission, its file, and the file-scan outbox row. New file rows also record the storage ETag for conditional reads by the scanner. The outbox is keyed by file ID so a retry always publishes the same logical job.

### Better Auth persistence

`users.id` is the shared UUID identity and `full_name` maps to Better Auth's name field. The issue #3 migration adds `users.image` for Better Auth's optional profile field and adds three tables:

- `auth_accounts` stores provider accounts and their credentials. A credential account uses the user's UUID as its account identifier. Better Auth hashes new passwords with its built-in scrypt implementation and stores the result in the linked credential account. The migration moves any existing hashes from `users.password_hash` into credential accounts and drops the old column so a hash has a single source of truth. [Better Auth credential storage and hashing](https://better-auth.com/docs/authentication/email-password#configuration)
- `auth_sessions` stores session tokens and expiration. A unique token identifies the session, and a `user_id` index supports account-level session management.
- `auth_verifications` stores Better Auth verification records and expiration, indexed by identifier.

Account and session rows reference `users.id`. The auth adapter translates `email_verified_at` into Better Auth's `emailVerified` boolean and translates verification writes back to the timestamp. Existing verification timestamps carry forward. The migration renames `DISABLED` to `SUSPENDED` in place so previously disabled accounts retain their status under the issue #3 contract.

### Authentication and authorization

| Request | JSON body | Successful response |
| --- | --- | --- |
| `POST /api/auth/sign-up` | `email`, `password` (8–128 characters), `fullName`, optional `phone` | `201`, user profile, session cookie |
| `POST /api/auth/sign-in` | `email`, `password` | `200`, user profile, session cookie |
| `GET /api/auth/get-session` | None | `200`, `principal.userId`, `principal.role`, and `expiresAt` |
| `POST /api/auth/sign-out` | `{}` | `200`, `{"success":true}`, cookie expiration |

Clients use the same-origin `/api/auth` base path. Send JSON and an `Origin` matching `BETTER_AUTH_URL` for mutations. Browser requests on the same origin supply the session cookie and mutation origin automatically. Redirects and cookie lifetime are controlled by the server. Sessions have a fixed seven-day lifetime. The cookie is HTTP-only with `SameSite=Lax`, and production sets `Secure`. Each protected request checks the stored session, current role, and account status in PostgreSQL. Registration creates an active participant. The verification mapping is in place for the future email verification flow.

Hono feature routes can apply `clientAddress`, `requireSession`, and `requireRole(...allowedRoles)` before checking resource ownership. Auth responses return `401` for missing, expired, or revoked sessions and `403` for suspended users or role mismatches. Next.js protects `/dashboard` for participants, `/workspace` for evaluators, and `/console` for admins. The layouts and individual pages check the role because a shared layout can stay mounted during navigation. Future protected data reads and mutations should enforce the same session, role, and resource checks where they access the data.

The credential endpoints share Redis limits of 60 requests per client per minute and 10 requests per normalized email per 15 minutes. With proxy trust disabled, requests without a trusted IP share the first limit. A Redis failure returns `503` before processing credentials.

### Test issue #3 on Ubuntu

1. From your Ubuntu checkout, select the branch, install dependencies, and protect the local environment file.

   ```bash
   git fetch origin
   git switch feat/3-better-auth-sessions-rbac
   umask 077
   just setup
   chmod 600 .env
   openssl rand -hex 32
   ```

   Set `BETTER_AUTH_SECRET` in `.env` to the generated value. Keep it stable across restarts. For this loopback test, set `APP_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_URL` to `http://localhost:3000`. Set `AUTH_TRUST_PROXY=false`. Keep the remaining Compose development settings from `.env.example`.

2. Start the dependencies, apply migrations, run CI, then start the development server. Run the test on a development database. Before migrating an existing database that you need to keep, back it up with `docker compose exec -T postgres pg_dump -U innofusion -d innofusion -Fc > innofusion-before-auth.dump` and protect the dump like database credentials. Stop the running app before migrating an existing database. The migration stops before copying credentials if any non-null legacy hash is outside Better Auth's scrypt format and leaves the original hashes intact. If it stops, identify the legacy password verifier and plan a compatible migration or password reset before retrying. A format check alone cannot verify an existing password.

   ```bash
   docker compose --env-file .env config --quiet
   just docker-up
   just db-migrate
   just ci
   bun run dev --hostname 127.0.0.1 --port 3000
   ```

3. In a second Ubuntu shell, check health and run the HTTP regression suite. Bun reads `DATABASE_URL` from `.env`, and it must point to the same development database as Next.js. The test creates and removes its own user. It uses Better Auth's verifier to confirm the stored hash matches the test password. It also checks auth cookies, input validation, allowed and denied page access for every role, live role and status changes, sign-out, expiration, and revocation.

   ```bash
   curl -fsS http://localhost:3000/api/health
   SCARPIN_AUTH_TEST_ORIGIN=http://localhost:3000 bun test src/modules/auth/auth.e2e.test.ts
   curl -sS -o /dev/null -w '%{http_code}\n' http://localhost:3000/api/auth/get-session
   ```

   Expect healthy PostgreSQL and Redis, one passing HTTP test, and `401` for the final anonymous request. To stop, press Ctrl+C in the app terminal and run `just docker-down` from the checkout.

### Test issue #4 on Ubuntu

An active participant can create a team in a published domain with `POST /api/teams` and a JSON body containing `name` and `domain_id`. The `201` response contains `team_id` and `invite_code`. A participant joins with `POST /api/teams/:id/members/accept` and a JSON body containing `invite_code`. A new membership returns `201`, and a valid replay returns the existing membership with `200`, even on a full team. An invalid invite, unknown team, or inactive team returns `404 INVALID_INVITE`. A fifth member gets `409 TEAM_FULL`, and an attempt to enter a second active team gets `409 ACTIVE_TEAM_EXISTS`.

`GET /api/teams/me` returns `{ "team": null }` for a participant without an active team. A roster includes the team, member display names and roles, and an `invite_code` field visible to the leader. Both write endpoints require the configured app origin. Leaders can share the code privately with intended teammates. The code and the team ID are needed to join.

Team creation commits the new team and its leader membership together. Both membership write paths lock the participant row before checking their active memberships, and acceptance locks the existing team row before validating the invite and counting seats. The leader counts toward the four seats. Keep this lock order in any future membership write path. The feature uses the existing schema and `unique_team_user` constraint.

1. On the Ubuntu server, use a disposable development checkout and database. After the branch is published, select it and prepare the environment. Install `jq` with `sudo apt-get install -y jq` if needed for the HTTP smoke test.

   ```bash
   git fetch origin
   git switch feat/4-teams
   umask 077
   just setup
   chmod 600 .env
   openssl rand -hex 32
   ```

   Set `BETTER_AUTH_SECRET` in `.env` to the generated value. Use `http://localhost:3000` for `APP_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_URL`, and set `AUTH_TRUST_PROXY=false` for this loopback test. Use the disposable Compose database URL from `.env.example` and keep the secret stable across restarts.

2. Start the dependencies, migrate the database, and run verification. The teams integration test creates fixtures, briefly adds a test constraint to simulate a failed leader insert, and cleans up after itself. Run it only against the disposable database. GitHub Actions runs the same test against a fresh PostgreSQL 17 service for pull requests.

   ```bash
   docker compose --env-file .env config --quiet
   just docker-up
   just db-migrate
   just db-seed
   just ci
   SCARPIN_TEAMS_TEST_DB=1 BETTER_AUTH_TELEMETRY=false bun test src/modules/teams/teams.e2e.test.ts
   bun run dev --hostname 127.0.0.1 --port 3000
   ```

   Expect the database test to pass for creation rollback, last-seat races, duplicate joins, create-versus-join races, and roster visibility. A Next.js process is needed for the HTTP smoke test below. The integration test sends requests directly to the mounted Hono app.

3. In a second Bash shell in the same checkout, sign up two participants, create a team, join it, and check both rosters. The published domain ID below comes from `just db-seed`.

   ```bash
   set -euo pipefail
   umask 077
   base=http://localhost:3000
   published_domain=503bd4d1-3d89-4656-a3f1-d63d90654ef1
   fixture="$(date +%s)-$$"
   leader_cookie=$(mktemp)
   member_cookie=$(mktemp)
   trap 'rm -f "$leader_cookie" "$member_cookie"' EXIT

   register() {
     local role=$1 cookie=$2 password
     password=$(openssl rand -hex 24)
     printf '%s' "$password" \
       | jq -Rs --arg fullName "Teams Smoke $role" \
         --arg email "teams-$role-$fixture@example.com" '{$fullName,$email,password:.}' \
       | curl -fsS -c "$cookie" -H "Origin: $base" -H 'Content-Type: application/json' \
         --data-binary @- "$base/api/auth/sign-up" > /dev/null
   }

   curl -fsS "$base/api/health"
   register leader "$leader_cookie"
   register member "$member_cookie"
   curl -fsS -b "$member_cookie" "$base/api/teams/me" | jq -e '.team == null'

   team=$(curl -fsS -b "$leader_cookie" -H "Origin: $base" -H 'Content-Type: application/json' \
     --data "$(jq -n --arg domain_id "$published_domain" '{name:"Teams Smoke",$domain_id}')" \
     "$base/api/teams")
   team_id=$(jq -er '.team_id' <<< "$team")
   invite_code=$(jq -er '.invite_code' <<< "$team")
   unset team

   for expected in 201 200; do
     status=$(printf '%s' "$invite_code" \
       | jq -Rs '{invite_code:.}' \
       | curl -fsS -o /dev/null -w '%{http_code}' -b "$member_cookie" \
         -H "Origin: $base" -H 'Content-Type: application/json' \
         --data-binary @- "$base/api/teams/$team_id/members/accept")
     test "$status" = "$expected"
   done
   unset invite_code

   curl -fsS -b "$leader_cookie" "$base/api/teams/me" | jq -e \
     --arg id "$team_id" '.team.team_id == $id and (.team | has("invite_code")) and (.team.members | length == 2)'
   curl -fsS -b "$member_cookie" "$base/api/teams/me" | jq -e \
     --arg id "$team_id" '.team.team_id == $id and (.team | has("invite_code") | not) and (.team.members | length == 2)'
   ```

   Exit the second shell to remove its cookie files. Stop the app with Ctrl+C and run `just docker-down` from the checkout. The manual smoke fixtures stay in the disposable database volume.

### Test issue #5 on Ubuntu

`GET /api/domains` and `GET /api/problems` return `{ items, page, limit, hasMore }` for published records. Use `page` and `limit` to paginate (defaults `1` and `20`, maximum page `10000` and maximum limit `100`). Only `/api/problems` accepts an optional `domainId` UUID. A problem is visible only while both it and its domain are published.

Active administrators can create drafts with `POST /api/admin/domains` and `POST /api/admin/problems`, and edit them with `PATCH /api/admin/domains/:id` and `PATCH /api/admin/problems/:id`. Append `/publication` to either PATCH path and send `{"isPublished":true}` to publish or `{"isPublished":false}` to unpublish. Each state change and its audit row commit together. Repeating a publication request that already matches the stored state creates no additional audit row.

Redis caches published list pages for `CATALOGUE_CACHE_TTL_SECONDS` (default `300`). An empty page for a published domain can be cached. A filter for an unknown or unpublished domain returns an empty page without adding a cache entry. Admin writes invalidate every list and filter at commit. A write fence blocks older cache fills and makes public reads use PostgreSQL while a change is in progress. If Redis is unavailable before an admin write, the endpoint returns `503 CATALOGUE_CACHE_UNAVAILABLE` before changing the catalogue. If a change commits and Redis cannot finalize invalidation, public reads use PostgreSQL until cache recovery can safely resume. Start the cache empty after restoring a PostgreSQL backup or switching to a different database.

Both public endpoints share a limit of 120 requests per minute per trusted client IP. Requests without a trusted IP share one quota. During a Redis outage, each app process uses a shared 120-request fallback budget per minute before returning `429` with `Retry-After`.

1. Use a disposable Compose stack on the Ubuntu server. Once the issue branch is available on GitHub, prepare the checkout. Install `jq` if needed with `sudo apt-get install -y jq`.

   ```bash
   git fetch origin
   git switch feat/5-catalogue-creation
   umask 077
   just setup
   chmod 600 .env
   openssl rand -hex 32
   ```

   Put the generated value in `BETTER_AUTH_SECRET` in `.env`. For this test, use `http://localhost:3000` for `APP_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_URL`, and set `AUTH_TRUST_PROXY=false`. Keep the Compose database and Redis URLs from `.env.example` and use `CATALOGUE_CACHE_TTL_SECONDS=300`.

   ```bash
   docker compose --env-file .env config --quiet
   just docker-up
   just db-migrate
   just ci
   bun run dev --hostname 127.0.0.1 --port 3000
   ```

2. Open a second Bash shell in the same checkout. Create a test account and confirm it receives `403` on an admin endpoint. Promote only this fixture in the disposable database, then sign in again.

   ```bash
   set -euo pipefail
   umask 077
   base=http://localhost:3000
   fixture="$(date +%s)-$$"
   cookie=$(mktemp)
   trap 'rm -f "$cookie"' EXIT
   password=$(openssl rand -hex 24)
   email="catalogue-$fixture@example.com"

   auth() {
     curl -fsS -b "$cookie" -c "$cookie" -H "Origin: $base" \
       -H 'Content-Type: application/json' --data "$2" "$base/api/auth/$1"
   }
   admin() {
     curl -fsS -b "$cookie" -H "Origin: $base" \
       -H 'Content-Type: application/json' -X "$1" \
       --data "$3" "$base/api/admin/$2"
   }

   curl -fsS "$base/api/health"
   admin_id=$(auth sign-up "$(jq -n --arg email "$email" --arg password "$password" \
     '{fullName:"Catalogue Smoke",$email,$password}')" | jq -er '.user.id')
   test "$(curl -sS -o /dev/null -w '%{http_code}' -b "$cookie" \
     -H "Origin: $base" -H 'Content-Type: application/json' --data '{}' \
     "$base/api/admin/domains")" = 403

   docker compose exec -T postgres psql -v ON_ERROR_STOP=1 \
     -U innofusion -d innofusion -v actor="$admin_id" <<'SQL'
   UPDATE users SET global_role = 'ADMIN' WHERE id = :'actor'::uuid;
   SQL

   auth sign-in "$(jq -n --arg email "$email" --arg password "$password" \
     '{$email,$password}')" > /dev/null
   unset password
   ```

3. Create a domain and problem, warm both public list variants, and check visibility, edits, and unpublishing.

   ```bash
   domain_id=$(admin POST domains "$(jq -n --arg slug "catalogue-$fixture" \
     '{name:"Catalogue Smoke",$slug,description:"A smoke test domain"}')" | jq -er '.item.id')
   problem_id=$(admin POST problems "$(jq -n --arg domainId "$domain_id" --arg referenceCode "SMOKE-$fixture" \
     '{$domainId,title:"Draft smoke problem",description:"A smoke test problem",$referenceCode}')" | jq -er '.item.id')
   domains="$base/api/domains?page=1&limit=100"
   problems="$base/api/problems?page=1&limit=100"
   filtered="$problems&domainId=$domain_id"

   curl -fsS "$domains" | jq -e --arg id "$domain_id" 'all(.items[]; .id != $id)'
   curl -fsS "$problems" > /dev/null
   curl -fsS "$filtered" | jq -e '.items == []'
   admin PATCH "problems/$problem_id/publication" '{"isPublished":true}' > /dev/null
   curl -fsS "$filtered" | jq -e '.items == []'
   admin PATCH "domains/$domain_id/publication" '{"isPublished":true}' > /dev/null
   curl -fsS "$domains" | jq -e --arg id "$domain_id" 'any(.items[]; .id == $id)'
   curl -fsS "$problems" | jq -e --arg id "$problem_id" 'any(.items[]; .id == $id)'
   curl -fsS "$filtered" | jq -e --arg id "$problem_id" 'any(.items[]; .id == $id)'
   admin PATCH "problems/$problem_id" '{"title":"Edited smoke problem"}' > /dev/null
   curl -fsS "$problems" | jq -e --arg id "$problem_id" \
     'any(.items[]; .id == $id and .title == "Edited smoke problem")'
   curl -fsS "$filtered" | jq -e --arg id "$problem_id" \
     'any(.items[]; .id == $id and .title == "Edited smoke problem")'
   admin PATCH "domains/$domain_id/publication" '{"isPublished":false}' > /dev/null
   curl -fsS "$domains" | jq -e --arg id "$domain_id" 'all(.items[]; .id != $id)'
   curl -fsS "$problems" | jq -e --arg id "$problem_id" 'all(.items[]; .id != $id)'
   curl -fsS "$filtered" | jq -e '.items == []'
   ```

4. Verify an unknown filter creates no Redis key. Check the unfiltered list's TTL, then confirm it works during a PostgreSQL stop. Run service-stop commands only on the disposable stack.

   ```bash
   unknown_id=$(cat /proc/sys/kernel/random/uuid)
   curl -fsS "$problems&domainId=$unknown_id" | jq -e '.items == []'
   unknown_digest=$(printf '["problems","%s",1,100]' "$unknown_id" | sha256sum | cut -d ' ' -f 1)
   test "$(docker compose exec -T redis redis-cli TTL "catalogue:v2:{public}:list:$unknown_digest")" = -2

   curl -fsS "$problems" > /dev/null
   digest=$(printf '%s' '["problems",null,1,100]' | sha256sum | cut -d ' ' -f 1)
   docker compose exec -T redis redis-cli TTL "catalogue:v2:{public}:list:$digest"
   docker compose stop postgres
   curl -fsS "$problems" | jq -e --arg id "$problem_id" 'all(.items[]; .id != $id)'
   docker compose up -d --wait postgres
   ```

   Expect a positive TTL no higher than `300` and a successful cached response during the stop. If the key expires during the stop, restart PostgreSQL, warm the same URL, and repeat.

5. Check PostgreSQL fallback and write behavior with Redis stopped, then inspect the audit trail.

   ```bash
   docker compose stop redis
   curl -fsS "$filtered" | jq -e '.items == []'
   test "$(curl -sS -o /dev/null -w '%{http_code}' -b "$cookie" \
     -H "Origin: $base" -H 'Content-Type: application/json' -X PATCH \
     --data '{"isPublished":true}' "$base/api/admin/domains/$domain_id/publication")" = 503
   docker compose up -d --wait redis
   curl -fsS "$filtered" | jq -e '.items == []'

   docker compose exec -T postgres psql -v ON_ERROR_STOP=1 \
     -U innofusion -d innofusion -v actor="$admin_id" <<'SQL'
   SELECT action, entity_type, entity_id, ip_address, metadata
   FROM audit_logs
   WHERE actor_user_id = :'actor'::uuid AND action LIKE 'catalogue.%'
   ORDER BY created_at, id;
   SQL
   ```

   Expect two creates, two publishes, one update, and one unpublish. The `503` produces no row. When finished, exit the second shell to remove its cookie file, press Ctrl+C in the app shell, and run `just docker-down`.

### Test issue #6 on Ubuntu

The upload API accepts PDF, PPT, and PPTX metadata with a matching filename extension. The upper limit is 10 MiB (10,485,760 bytes). A lower `MAX_UPLOAD_SIZE_BYTES` value applies to both signing and completion. Set `SUBMISSION_DEADLINE_UTC` to the event's cutoff as an ISO 8601 UTC timestamp ending in `Z`. Leave it blank to close new uploads. A signed PUT expires at the configured TTL or earlier if the deadline is near.

| Request | Expected result |
| --- | --- |
| `POST /api/submissions/upload-url` | `200` with `uploadUrl`, `objectKey`, and required headers. The leader supplies the team, problem, filename, MIME type, exact byte count, and SHA-256 claim. |
| Signed PUT to storage | Send the original file as the body with the returned headers. A browser supplies the signed content length when it sends a `File`. A second PUT to the same key fails the create-only condition. |
| `POST /api/submissions/complete` | `202` for a new submission and file in `PENDING_SCAN`. A retry for the same upload returns the existing records with `200`; a different upload loses with `409 SUBMISSION_EXISTS`. |
| `GET /api/submissions/status?teamId=<id>` | An active team member can read status. The API returns `{ "submission": null }` before completion. |

Non-leaders receive `403 TEAM_LEADER_REQUIRED` when signing or completing. Completion checks the leader, selected problem, deadline, upload ownership, stored MIME, and exact byte count. The file remains pending until issue #7's scanner verifies the bytes and checksum. A rejected file still belongs to the team's existing submission. A subsequent replacement flow must preserve that same submission record.

Signing and completion share a limit of 20 requests per minute per signed-in user. Excess requests receive `429` with `Retry-After`. The submission status endpoint stays available during a Redis outage. Mutations return `503` until the quota store recovers.

1. On Ubuntu, use a disposable development checkout. Install `jq` if needed with `sudo apt-get install -y jq`. Once the feature branch is available on GitHub, prepare the checkout.

   ```bash
   git fetch origin
   git switch feat/6-r2-upload
   umask 077
   just setup
   chmod 600 .env
   openssl rand -hex 32
   date -u -d '+1 hour' '+%Y-%m-%dT%H:%M:%SZ'
   ```

   Put the generated secret and temporary deadline into `BETTER_AUTH_SECRET` and `SUBMISSION_DEADLINE_UTC` in `.env`. For the loopback smoke test, use `http://localhost:3000` for `APP_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_URL`, with `AUTH_TRUST_PROXY=false`. Keep the Compose MinIO and LocalStack URLs.

   ```bash
   docker compose --env-file .env config --quiet
   just docker-up
   just db-migrate
   just db-seed
   just ci
   SCARPIN_SUBMISSIONS_TEST_DB=1 SCARPIN_SUBMISSIONS_TEST_STORAGE=1 BETTER_AUTH_TELEMETRY=false \
     bun test src/modules/submissions
   bun run dev --hostname 127.0.0.1 --port 3000
   ```

   The opt-in test uses a disposable database and bucket. It creates fixtures and briefly adds a database constraint to verify rollback. GitHub Actions runs this test against disposable PostgreSQL and MinIO, with a simulated SQS failure.

2. In a second Ubuntu shell in the same checkout, start the scan-job dispatcher. Leave it running for the smoke test.

   ```bash
   just worker-file-scan-dispatch
   ```

3. In a third Bash shell, create a participant and team, then upload a small PDF from the Ubuntu server directly to MinIO. The domain and problem IDs below are from `just db-seed`. The fixture uses the allowed file metadata to test transport. Use a genuine PDF for the future scanner smoke test.

   ```bash
   set -euo pipefail
   umask 077
   base=http://localhost:3000
   cookie=$(mktemp)
   file=$(mktemp --suffix=.pdf)
   trap 'rm -f "$cookie" "$file"' EXIT
   printf '%s\n' '%PDF-1.4' '%%EOF' > "$file"
   email="submission-$(date +%s)-$$@example.com"

   curl -fsS "$base/api/health"
   openssl rand -hex 24 | tr -d '\n' \
     | jq -Rs --arg email "$email" '{fullName:"Submission Smoke",$email,password:.}' \
     | curl -fsS -c "$cookie" -H "Origin: $base" -H 'Content-Type: application/json' \
       --data-binary @- "$base/api/auth/sign-up" > /dev/null

   team_id=$(jq -n '{name:"Submission Smoke",domain_id:"503bd4d1-3d89-4656-a3f1-d63d90654ef1"}' \
     | curl -fsS -b "$cookie" -H "Origin: $base" -H 'Content-Type: application/json' \
       --data-binary @- "$base/api/teams" | jq -er '.team_id')
   size=$(stat -c '%s' "$file")
   checksum=$(sha256sum "$file" | cut -d ' ' -f 1)
   signed=$(jq -n --arg teamId "$team_id" --argjson sizeBytes "$size" --arg checksumSha256 "$checksum" \
     '{$teamId,problemStatementId:"c08442e6-b54f-4a03-9fb8-ca63c4dd79de",
       filename:"smoke.pdf",mimeType:"application/pdf",$sizeBytes,$checksumSha256}' \
     | curl -fsS -b "$cookie" -H "Origin: $base" -H 'Content-Type: application/json' \
       --data-binary @- "$base/api/submissions/upload-url")
   object_key=$(jq -er '.objectKey' <<< "$signed")
   upload_url=$(jq -er '.uploadUrl' <<< "$signed")
   unset signed

   direct_put() {
     printf 'url = "%s"\n' "$upload_url" \
       | curl -sS --config - -o /dev/null -w '%{http_code}' --upload-file "$file" \
         -H 'Content-Type: application/pdf' -H 'If-None-Match: *'
   }
   test "$(direct_put)" = 200
   test "$(direct_put)" = 412
   unset upload_url
   ```

4. Complete and replay the upload. Verify `PENDING_SCAN` and the scan message. To exercise recovery, stop `localstack` immediately before completion on the disposable stack. The completion still returns the durable pending submission. Restore LocalStack and recreate the test queue if needed. Allow at least 30 seconds for the next dispatch attempt.

   ```bash
   complete() {
     jq -n --arg teamId "$team_id" --arg objectKey "$object_key" \
       '{$teamId,$objectKey,projectTitle:"Upload Smoke",abstract:"Smoke abstract",description:"Smoke description"}' \
       | curl -fsS -b "$cookie" -H "Origin: $base" -H 'Content-Type: application/json' \
         --data-binary @- "$base/api/submissions/complete"
   }
   initial=$(complete)
   test "$(complete | jq -S -c .)" = "$(jq -S -c . <<< "$initial")"
   file_id=$(jq -er '.fileId' <<< "$initial")
   curl -fsS -b "$cookie" "$base/api/submissions/status?teamId=$team_id" \
     | jq -e --arg id "$file_id" '.submission | .fileId == $id and .status == "PENDING_SCAN" and .scanStatus == "PENDING_SCAN"'
   ```

   If you stopped LocalStack, restore it before checking the message.

   ```bash
   docker compose up -d --wait localstack
   docker compose exec -T localstack awslocal sqs create-queue --queue-name file-scan
   ```

   ```bash
   docker compose exec -T localstack awslocal sqs receive-message \
     --queue-url http://localhost:4566/queue/us-east-1/000000000000/file-scan \
     --wait-time-seconds 20 --query 'Messages[].Body' --output json \
     | jq -e --arg id "$file_id" 'any((. // [])[] | fromjson; .version == 1 and .type == "file-scan" and .jobId == $id)'
   ```

   Repeat the receive if the dispatcher is still in its retry delay. Receiving the message temporarily hides it from other consumers. It does not delete it.

5. For college-server deployment, keep the Cloudflare bucket private. Set `R2_ACCOUNT_ID` and use credentials scoped to the submission bucket. Clear `R2_ENDPOINT_URL` to select Cloudflare R2, and set `SQS_FILE_SCAN_QUEUE_URL` to the deployment's scan queue. Use separate queue credentials and grant the dispatcher `SendMessage` on that queue. In R2's bucket CORS settings, replace the example origin with the exact HTTPS app origin.

   ```json
   [
     {
       "AllowedOrigins": ["https://your-app.example"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["Content-Type", "If-None-Match"],
       "MaxAgeSeconds": 300
     }
   ]
   ```

   Use the web deployment steps below to build and start Next.js. Run the dispatcher as a separate long-running process on the same server. For example, create `/etc/systemd/system/innofusion-file-scan-dispatch.service` with your account and paths substituted.

   ```ini
   [Unit]
   Description=InnoFusion file-scan outbox dispatcher
   After=network-online.target
   Wants=network-online.target

   [Service]
   User=YOUR_SERVER_USER
   WorkingDirectory=/ABSOLUTE/PATH/TO/scarpin
   EnvironmentFile=/ABSOLUTE/PATH/TO/scarpin/.env
   ExecStart=/ABSOLUTE/PATH/TO/bun src/workers/dispatch-file-scans.ts
   Restart=on-failure
   RestartSec=5
   TimeoutStopSec=12s

   [Install]
   WantedBy=multi-user.target
   ```

   ```bash
   command -v bun
   sudo systemctl daemon-reload
   sudo systemctl enable --now innofusion-file-scan-dispatch
   sudo systemctl status innofusion-file-scan-dispatch
   sudo journalctl -u innofusion-file-scan-dispatch -n 40
   ```

   Run `just cleanup-submission-uploads` regularly on the server. Each run deletes up to 50 unclaimed objects whose PUT URLs expired more than 24 hours ago. It checks that no submission file refers to the key. Increase the run frequency if expired intents accumulate. Reserve lifecycle rules for data you can expire independently since the `submissions/` prefix also contains committed artifacts.

   The outbox retries unresolved sends after 30 seconds. The same file is always published with the same job ID. The scanner must handle duplicate deliveries, including a send accepted by SQS before the dispatcher records success.

   The dispatcher validates its runtime configuration before polling. On shutdown it cancels the queue request and disconnects any active dispatch transaction so unpublished work can be retried. A 10-second shutdown deadline bounds the process exit if a dependency stalls.

   To finish the disposable smoke test, exit the third shell, stop the dispatcher and app with Ctrl+C, then run `just docker-down`.

### Serve the Ubuntu deployment over HTTPS

Set `APP_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_URL` to the same public HTTPS origin without a path. Use deployment credentials in `.env`. Keep PostgreSQL and Redis on private interfaces. Build and start Next.js on loopback behind your HTTPS reverse proxy.

```bash
just db-migrate
just build
NODE_ENV=production bun run start --hostname 127.0.0.1 --port 3000
```

If Nginx is the trusted ingress, add this location to its existing HTTPS virtual host and enable `AUTH_TRUST_PROXY=true` in `.env` before restarting Next.js. The proxy must overwrite `X-Innofusion-Client-IP` and the app port must remain reachable only by the trusted ingress. With an upstream proxy or CDN, configure Nginx to derive `$remote_addr` from your trusted upstream before enabling this option.

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Innofusion-Client-IP $remote_addr;
}
```

```bash
sudo nginx -t
sudo systemctl reload nginx
curl -fsS https://your-app.example/api/health
curl -sS -o /dev/null -w '%{http_code}\n' https://your-app.example/api/auth/get-session
```

Replace `your-app.example` with your hostname. Expect a healthy response, then `401`. To verify `Secure` cookie issuance with the full test, point `SCARPIN_AUTH_TEST_ORIGIN` at an HTTPS staging deployment wired to the development database and run the same regression command.
