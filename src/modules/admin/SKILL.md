---
name: innofusion-admin
description: Implement admin triage, evaluator assignment, publishing, and immutable auditing.
---

# Admin and audit

Require an eligible Better Auth session with administrative privileges on all admin routes. Derive the acting user and client IP from trusted server context. Configure trusted proxy handling before using forwarded address headers.

## Operations

- `GET /admin/submissions` validates filters and pagination and orders by a stable tuple with a unique tie-breaker. Include status and scan state for triage. Use explicit projections to keep internal fields and private URLs out of list responses.
- `POST /admin/submissions/:id/assignments` validates the target submission and each eligible evaluator. Assign only reviewable submissions with clean files. Create assignments and append audit records in a transaction. Handle duplicate assignment attempts consistently using the submission/evaluator uniqueness constraint. Queue assignment email after commit.
- Admin domain and problem publishing updates catalogue rows and appends audit events in the same transaction. After commit, invalidate the affected catalogue entries using the catalogue module.

`audit_logs` stores `actor_user_id`, `action`, `entity_type`, `entity_id`, `metadata`, `ip_address`, and `created_at` alongside its UUID primary key. Select stable action and entity names, record minimal state changes, and keep records append-only. Expose authorized, paginated reads to the audit console. Verify that an audit write failure rolls back its privileged mutation, that duplicate assignment does not produce a misleading audit trail, and that public catalogue state follows committed publication.
