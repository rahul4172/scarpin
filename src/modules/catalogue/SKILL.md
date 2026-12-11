---
name: innofusion-catalogue
description: Implement public domains and problem listings with publication-aware Redis caching.
---

# Public catalogue

`domains` has a unique `slug` and `is_published`. `problem_statements` references its domain and has `reference_code` and `is_published`. The diagram gives `reference_code` type `varchar`.

## Cache-aside reads and publishing

1. `GET /domains` and `GET /problems` validate query parameters and use Redis keys derived from normalized filters and pagination. Keep cache keys bounded and versioned.
2. On a hit, return a validated public representation. On a miss or Redis failure, query PostgreSQL for published records. A public problem must belong to a published domain. Use deterministic ordering and cache successful public results, including empty lists, with `CATALOGUE_CACHE_TTL_SECONDS`.
3. Admin create, edit, publish, unpublish, and delete operations use the admin audit contract. Invalidate affected domain and problem variants after commit. Use a generation or equivalent mechanism so a query started before commit cannot repopulate the current cache generation with stale records. Account for Redis recovery and TTL when invalidation temporarily fails.
4. Keep draft, personalized, and admin responses outside this cache. Trace hits, misses, and failed writes using low-cardinality fields.

Verify hit and miss behavior, Redis outage fallback, publication filtering, cross-domain changes, every affected filter after unpublish, and a stale reader racing cache invalidation.
