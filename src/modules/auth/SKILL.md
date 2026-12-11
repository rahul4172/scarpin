---
name: innofusion-auth
description: Implement Better Auth identity, session validation, and authorization for InnoFusion.
---

# Auth and access control

Own the Better Auth integration and identity DTOs here. Keep session and RBAC middleware in `src/server/middleware/`. The registration sequence shows sign-up and sign-in under `/auth` relative to the API prefix. Bind Better Auth's actual endpoints and client base path explicitly. Let Better Auth own credential hashing and session issuance.

Use `users.id` as the stable identity across the platform. Map unique `email`, `full_name`, `phone`, `email_verified_at`, `global_role`, and `status` to the intended profile and policy. Keep `password_hash` internal. Resolve how Better Auth's credential, verification, account, and session persistence maps to this core schema before writing migrations. Keep one authoritative credential and verification flow.

## Implementation contract

1. Validate profile inputs and forward supported credential requests to Better Auth. Set initial role and status server-side. Use secure, HTTP-only session cookies in production and configure trusted origins for cookie-authenticated mutations.
2. Resolve a verified session and current account status from server-side state on each protected path. Expose a minimal typed principal in the Hono context. Apply global authorization before resource checks.
3. Use `team_members.team_role` for leadership and assignment ownership for evaluator access. Reject unauthenticated requests with 401 and authenticated requests lacking permission with 403, subject to the route's resource disclosure policy.
4. Apply privileged role or status changes through the admin audit contract. Prevent stale sessions from preserving privileges after revocation.

Verify registration, credential failure, expired and revoked sessions, disabled accounts, email verification mapping, role escalation attempts, and team-scoped permission checks. Exclude passwords, raw session tokens, and cookies from diagnostics.
