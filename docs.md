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

After the issue branch is pushed, use it for pre-merge testing. Switch to `main` once the change is merged.

```bash
git clone git@github.com:y4sh-codes/scarpin.git
cd scarpin
git switch chore/1-local-infra-drizzle-schema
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

`just db-migrate` applies the checked-in migration. Use `just db-generate` when making intentional edits to the Drizzle schema. Use `just db-push` only against a disposable development database.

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

Expect Redis to return `PONG`, both SQS URLs to appear, and MinIO to return HTTP `403` for anonymous bucket listing. Substitute the configured bucket if you changed `R2_BUCKET_NAME`. A fresh database should show ten public tables, eight enums, ten primary keys, thirteen foreign keys, eight unique constraints, and one check constraint.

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

### Stop or diagnose the stack

```bash
docker compose ps
docker compose logs --tail=100 postgres redis minio localstack
just docker-down
```

`just docker-down` preserves the PostgreSQL and MinIO volumes. Redis data and LocalStack queues are ephemeral in this stack. Rerun `just docker-up` to recreate the local queues. If a dependency port is occupied, use a different host-side port in Compose and update its corresponding URL in `.env`. When changing LocalStack's published port, also update `LOCALSTACK_HOST` and both queue URLs.

## Core schema decisions

The ten tables and their relationships follow the [core data model](docs/architecture/InnoFusion%204.0%20%E2%80%94%20Core%20PostgreSQL%20Data%20Model.png). The first migration uses UUID primary keys generated by PostgreSQL, timezone-aware timestamps, and foreign keys with PostgreSQL's default `NO ACTION` behavior. Services update `updated_at` with their state changes. Required columns are non-null. `users.phone`, `users.password_hash`, `users.email_verified_at`, `submissions.submitted_at`, and `audit_logs.ip_address` allow null because those values can be absent. A submission receives `submitted_at` when its file has passed scanning.

| Enum | Values | Initial value |
| --- | --- | --- |
| Global role | `PARTICIPANT`, `EVALUATOR`, `ADMIN` | `PARTICIPANT` |
| Account status | `ACTIVE`, `DISABLED` | `ACTIVE` |
| Team status | `ACTIVE`, `INACTIVE` | `ACTIVE` |
| Team role | `LEADER`, `MEMBER` | Explicit at insert |
| Submission status | `PENDING_SCAN`, `SUBMITTED`, `REJECTED`, `EVALUATED` | `PENDING_SCAN` |
| Scan status | `PENDING_SCAN`, `CLEAN`, `REJECTED` | `PENDING_SCAN` |
| Assignment status | `ASSIGNED`, `COMPLETED`, `REVOKED` | `ASSIGNED` |
| Recommendation | `ACCEPT`, `REJECT` | Explicit at insert |

The enum labels are initial schema choices where the diagrams leave them open. Evaluation scores use PostgreSQL `decimal` with unconstrained precision and scale until scoring policy is defined. The file table checks that stored sizes are between 1 and 10,485,760 bytes. Team capacity is enforced by the team service's parent-row lock protocol when membership writes are implemented. The migration adds a PostgreSQL trigger to reject updates, deletes, and truncation of audit records. Audit metadata defaults to an empty object. The audit actor references `users.id`, and the audited entity ID is polymorphic.

### Better Auth persistence

`users.id` is the shared identity and `full_name` maps to Better Auth's name field. Better Auth will own credential hashes in its account storage and manage verification records and sessions in dedicated tables when auth is implemented. The core diagram's `users.password_hash` is nullable and stays unused by the auth integration. The auth adapter will expose Better Auth's `emailVerified` state from `email_verified_at` and translate verification updates back to that timestamp. This keeps one persisted source for email verification state. Auth supporting tables and adapter code belong to the auth migration and implementation.
