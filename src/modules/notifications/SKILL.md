---
name: innofusion-notifications
description: Define SQS email contracts and replay-safe notification delivery.
---

# Email notifications

Feature modules and the upload worker publish validated jobs to the `email` queue. The email worker owns the provider call. Keep job schema and template input contracts here. Use a schema version, template identifier, stable delivery key, recipient reference or minimum required recipient data, typed template fields, and correlation ID. Queue messages should contain only data required for delivery.

| Template | Trigger and required data |
| --- | --- |
| Submission clean confirmation | Committed clean verdict, submission reference and recipient. |
| File rejection | Committed rejected verdict, submission reference and a participant-safe reason. |
| Team invite | Authorized invitation, team name and invite link for the intended recipient. |
| Evaluator assignment | Committed assignment, assignment reference and evaluator destination. |

Publish after the originating change is durable and define recovery if publication fails. Derive the delivery key from the event, template, and recipient. Preserve the same key on retry and use provider idempotency or durable delivery tracking with a documented strategy for ambiguous provider responses. Acknowledge after durable handling. Retry transient provider errors and route unprocessable messages through the configured redrive policy.

Escape user-provided template fields, validate generated links against the app origin, and keep invite URLs, recipient addresses, and provider keys out of logs. Test duplicate delivery, timeouts after the provider accepts a request, unsafe template input, and unavailable recipients.
