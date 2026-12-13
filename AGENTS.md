# Repository instructions

Read all three PNGs in `docs/architecture/` before changing workflows, schema, or infrastructure boundaries. Read the module's `SKILL.md` before editing any file in that module. For cross-module work, read every affected skill, including `src/workers/SKILL.md` when changing a queue contract or worker. During initial scaffolding keep every TypeScript, React, SQL, and worker source file empty until implementation is requested.

## Boundaries and invariants

- Serve the four surfaces from Next.js App Router. Mount the Hono modular monolith at `/api/[[...route]]` via `src/server/app.ts`. Keep feature routes in their owning modules and use shared middleware for identity, authorization, validation, rate limiting, and observability.
- Validate every external boundary with strict Zod schemas. Cover request parameters, queries, bodies, runtime configuration, queue messages and provider responses. Keep public response DTOs explicit and use consistent errors. Apply Better Auth session checks, account status and RBAC, then enforce resource ownership from database state. Treat team leadership as team-scoped.
- Create a team and leader membership atomically. On invite acceptance, lock the team row with `SELECT ... FOR UPDATE`, then validate the invitation, check the roster, and insert membership in the same transaction. Every path that can increase team size uses the same lock. Enforce four members inclusive of the leader and preserve the named membership uniqueness constraint.
- Keep submissions in a private R2 bucket. The API issues short-lived object-specific signatures and handles metadata only. Browsers transfer file bytes directly to R2, with zero API file proxying. Authorize and recheck the leader, deadline, and upload ownership at both submission boundaries. Require a clean file and assignment ownership before an evaluator download.
- Cache only published catalogue views in Redis with a TTL. PostgreSQL is authoritative. Invalidate every affected list and filter variant after committed admin writes. Guard against an older read repopulating an invalidated cache and handle Redis outages without widening visibility.
- Use separate SQS `file-scan` and `email` queues with versioned payloads and stable deduplication keys. Commit database changes before publishing dependent jobs. Define durable recovery for the commit-to-publish gap and make consumers safe under redelivery. Scanner failures that prevent a verdict must leave the file unavailable for review.
- Keep `audit_logs` append-only. Write one audit record for each privileged mutation in the same PostgreSQL transaction as its state change. Use the authenticated actor and trusted client address. Keep credentials, signed URLs, and unnecessary personal data out of audit metadata and logs.
- Keep enum values and database constraints consistent across migrations, API contracts, and workers. Document any schema extension the diagrams do not specify before implementing it.

## Layout and conventions

`src/app/` owns pages and the Hono adapter. `src/server/` composes routers and cross-cutting middleware. `src/modules/` owns input schemas and business logic. `src/db/` owns the PostgreSQL client, Drizzle schema and migrations. `src/lib/` owns external clients and diagnostics. `src/workers/` holds independently deployable consumers. `src/components/` separates shared UI from surface-specific UI.

Use TypeScript strict mode and infer types from Zod and Drizzle where possible. Keep route handlers thin and transaction boundaries in the owning service. Parameterize database queries, validate configuration before use, and give logs structured correlation fields. Propagate traces through queue messages without embedding credentials or private object URLs. Use stable pagination and ordering where the UI exposes lists.

## Local and CI commands

Use `just setup` for dependencies, `just docker-up` and `just docker-down` for infrastructure, and `just dev` plus `just dev-workers` for development. Use `just db-generate` and `just db-migrate` for versioned schema changes. Use `just db-push` only against a disposable local database, and use `just db-studio` or `just db-seed` for local inspection or fixture setup. Each worker has an individual recipe.

Run `just lint`, `just typecheck`, `just knip`, `just test`, and `just build` through `just ci`. Use `just format` for formatting and `just start` to serve a built bundle. Record checks blocked by empty entry points during the scaffold phase.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
