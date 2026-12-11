---
name: innofusion-submissions
description: Implement private R2 presigned submission uploads and enqueue scan jobs.
---

# Submission upload

`submissions.team_id` is unique. `submission_files` references its submission and tracks unique `object_key`, `original_filename`, `mime_type`, `size_bytes`, `checksum_sha256`, `scan_status`, and `uploaded_at`. Use `10485760` bytes for the PPT/PDF limit. The implementation must define the exact approved presentation formats before signing or scanning them.

## Three-step protocol

1. `POST /submissions/upload-url` validates file metadata and confirms authenticated team membership, leader permissions, a valid problem selection, an open deadline, and eligibility for a unique team submission. Generate an unpredictable server-owned key and a short-lived signature using `PRESIGNED_UPLOAD_TTL_SECONDS`. Bind the upload to team, object key and declared constraints so completion can verify provenance.
2. The browser uploads directly to the private R2 bucket using the signed PUT and its required headers. Use bucket CORS for the permitted origin. Check the file limit before signing and enforce actual limits at completion and scan time. Use storage controls and object identity checks to prevent an unexpired PUT from replacing bytes after verification.
3. `POST /submissions/complete` rechecks authorization and deadline, verifies upload provenance and object metadata, then creates the unique submission and a `PENDING_SCAN` file row in one transaction. After commit, enqueue `file-scan` with stable submission and file identifiers. Recover interrupted publication and make same-upload retries converge on the existing records. Concurrent completions must preserve the unique team constraint.

Expose processing status until the worker returns its verdict. Treat checksums supplied by clients as claims until verified against the stored bytes. Scope object keys and clean up abandoned uploads through an explicit lifecycle strategy. Coordinate rejected-upload recovery with the one-submission rule. Verify tampered keys, deadline crossing, false size claims, repeated completion, concurrent uploads, and queue publication loss.
