---
name: innofusion-workers
description: Implement the standalone SQS upload scanner and email consumer.
---

# Queue workers

Deploy `upload-worker.ts` and `email-worker.ts` as independent consumers, each with least-privilege queue and downstream access. Local workers use the Compose SQS endpoint when configured. Each validates its environment and versioned messages before handling them.

## Upload worker

1. Consume `file-scan`, load the file and submission from PostgreSQL, and read the expected private R2 object using its committed identity. Validate the message against the stored relationship. Skip a completed scan only when its notification has been handed off or can be recovered.
2. Bound object reads to the configured 10 MB limit. Verify extension, declared MIME, magic bytes, actual size, and SHA-256. Scan for malware and extract applicable PDF metadata with bounded resources. A scanner timeout or outage is retryable. Preserve the pending state until a valid verdict exists.
3. Persist a clean verdict and `SUBMITTED` submission state together. Persist a rejected verdict and durable reason for an invalid file. The core schema leaves storage for the reason and extracted metadata open. Coordinate that design before using it.
4. After commit, publish the corresponding confirmation or rejection to the `email` queue. Keep the status transition and notification replay-safe across process crashes and SQS redeliveries.

## Email worker

Consume validated `email` jobs, render the selected template, and send through the notification provider. Preserve delivery idempotency and classify transient failures separately from permanent payload or provider errors. Follow the notifications skill for template inputs and delivery keys.

## Consumption and verification

Use bounded concurrency and long polling, extend message visibility for long scans, and acknowledge only after durable handling. Stop taking new work on shutdown and drain outstanding work within the runtime's deadline. Use a dead-letter redrive policy and emit correlated traces, structured metrics, and sanitized Sentry errors for processing failure. Verify duplicate deliveries, visibility expiry, checksum mismatch, transient scanner or provider outages, and worker restart between commit and notification publication.
