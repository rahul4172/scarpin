---
name: innofusion-evaluations
description: Implement evaluator-scoped file access and transactional scoring policy.
---

# Evaluator workspace

`evaluator_assignments` references `submissions` and the evaluator and assigner in `users`. Preserve `unique_submission_evaluator (submission_id, evaluator_user_id)`. `evaluations.assignment_id` is unique and references one assignment. Score uses PostgreSQL `decimal`, feedback uses `text`, and recommendation uses an enum.

## Access and review

- `GET /evaluator/assignments/:id` requires the evaluator role and ownership of the current assignment. Validate assignment and submission state and require a clean file. Return a minimal DTO and a short-lived private R2 GET URL governed by `PRESIGNED_DOWNLOAD_TTL_SECONDS`. Mark signed responses private and prevent signed URLs from entering logs or shared caches.
- `POST /evaluations` validates assignment ID, score, feedback, and recommendation at the boundary. Recheck assignment ownership and eligibility during the write. Preserve decimal precision and enforce one evaluation per assignment via the unique constraint. Treat repeat requests according to a defined replay policy.
- Keep aggregation rules in `policy.ts`. Define the score range and precision, recommendation enum, required reviews, and completion behavior when product policy is available. Coordinate writes for the same submission through a transaction so concurrent final reviews advance aggregate status consistently.

Verify cross-evaluator access, revoked or inactive assignments, non-clean files, invalid scores, duplicate reviews, and concurrent reviews reaching the policy threshold.
