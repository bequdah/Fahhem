# Study API rate limiting

The authenticated account ID, verified with Supabase by the API, is the key; no request-supplied user ID, IP, or browser storage is trusted. Local key-free preview shares a guest bucket. The public health and owner documentation endpoints are unaffected.

| Scope | Default rolling window | Runtime override |
| --- | --- | --- |
| All study POST requests (including cache hits and malformed input) | 60 / minute | FAHHEM_RATE_REQUESTS_PER_MINUTE |
| Explain | 25 new generations / minute | FAHHEM_RATE_EXPLAIN_PER_MINUTE |
| Quiz | 10 new generations / minute | FAHHEM_RATE_QUIZ_PER_MINUTE |
| Ask Faheem | 20 new generations / minute | FAHHEM_RATE_ASK_PER_MINUTE |
| Exam | 3 new generations / 5 minutes | FAHHEM_RATE_EXAM_PER_5_MINUTES |
| Lecture audio | 5 new generations / 5 minutes | FAHHEM_RATE_AUDIO_PER_5_MINUTES |

The first check runs after authentication, before JSON parsing. The second runs after validation and, for cached modes, after the cache lookup and only when no matching generation is already in progress. A cache hit or coalesced waiter uses no generation quota. Ask Faheem is uncached. A reservation is an attempted logical generation: context expansion, exam batches, TTS script/synthesis and fallback calls are not counted individually; failed or cancelled attempts are not refunded. An invalid input does not consume generation quota. Requests denied by a limit do not extend the rolling window.

Rate-limited calls return HTTP 429, Retry-After (seconds), private/no-store, and JSON with error, code FAHHEM_RATE_LIMIT and retryAfterSeconds. The client displays a temporary pause with a countdown; it does not automatically retry. An upstream provider 429 is distinct. OpenAPI and Engineering Explorer show the two checks.

No database migration, new dependency or key is needed. Values can be changed in the API environment or .env.docker; restart/rebuild the service after changing runtime configuration. All values must be integers 1–1000. Defaults leave regular students ample room and are initial engineering choices, not measured provider capacity. Monitor and tune with representative workloads.

Limitations: this implementation stores bounded rolling windows in memory (5000 active account/scope buckets), refuses new buckets at capacity rather than evicting active entries, and expires idle windows. Counters reset on restart and are not shared across instances, accounts or local/cloud deployments. This is not a distributed/global budget, concurrent-generation cap, DDoS defense or a substitute for upstream quotas. A shared atomic limiter and global provider budget are future scaling improvements.

Verification: server unit tests use a fake clock, mocked providers and a real local Express app to test expiry, identity isolation, invalid input, 429 and Retry-After, cache reuse/coalescing and the aggregate cap. Client tests cover the timed error contract. To verify visually without generating real AI bursts, use a separate local authenticated demo with FAHHEM_RATE_REQUESTS_PER_MINUTE=1 and a fresh window, load a test slide twice within a minute (or send two real study requests), confirm the notice and retry after the wait; restore the default afterward. Do not lower production limits or artificially flood Gemini to collect evidence.
