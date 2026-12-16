# 04 — VAL-07 Executed Cases (PASS subset, 32/43)

**Scope:** only the 32 VAL-07 cases not dependent on H-C01 were executed. All 32 Vitest tests passed. VAL-07 overall is still **BLOCKED** (11 H-C01-dependent cases) — this is not VAL-07 PASS. No VAL-08/09/10 test ran.

Full required assertion, forbidden write set, evidence requirement and actual result for every case are in `01-CASE-RESULTS.csv`. Test assertions are in `research/g1-batch-c/tests/val07.test.ts`; results in `evidence/vitest-results.json`.

| Case | Scenario (R4) | Test line | Actual result |
|---|---|---:|---|
| V07-01 | Normal: begin PENDING attempt + persist outbox row in same reference-store transaction | 53 | **PASS** — assertions passed |
| V07-02 | Crash after business commit, before enqueue; reload temp store | 69 | **PASS** — assertions passed |
| V07-03 | Queue cleared/lost after relay before worker | 84 | **PASS** — assertions passed |
| V07-04 | Sequential duplicate delivery same `taskId:attemptNo` before claim | 100 | **PASS** — assertions passed |
| V07-05 | Duplicate delivery when attempt SUCCEEDED and Task AWAITING_ACCEPTANCE | 127 | **PASS** — assertions passed |
| V07-06 | Duplicate delivery after ACCEPTED | 140 | **PASS** — assertions passed |
| V07-07 | Worker received provider success but crashes before store write-back; reload | 156 | **PASS** — assertions passed |
| V07-08 | Crash after attempt success write-back, before queue ACK; reload | 178 | **PASS** — assertions passed |
| V07-09 | Provider timeout/maybe_sent with lookup supported | 194 | **PASS** — assertions passed |
| V07-10 | Provider timeout with no lookup/idempotency support | 214 | **PASS** — assertions passed |
| V07-12 | Same idempotency key with conflicting payload/context | 230 | **PASS** — assertions passed |
| V07-13 | Attempt key and per-call requestId are verifiable via test-only AttemptCallEvidence (R2-01) | 244 | **PASS** — assertions passed |
| V07-14 | Distinct logical calls; retry/lookup retains requestId | 257 | **PASS** — assertions passed |
| V07-15 | Repeat recovery/re-delivery after crash for same key | 271 | **PASS** — assertions passed |
| V07-16 | Fault injection at pre-commit and after-first-write of business+outbox transaction | 292 | **PASS** — assertions passed |
| V07-17 | Repeated outbox relay sweeps and restarts | 313 | **PASS** — assertions passed |
| V07-18 | Final cardinality all VAL-07 paths + D-09 boundary | 332 | **PASS** — assertions passed |
| V07-29 | Repeated lookup uses original requestId | 348 | **PASS** — assertions passed |
| V07-30 | AttemptCallEvidence required fields | 360 | **PASS** — assertions passed |
| V07-31 | One Attempt with multiple logical Provider calls | 374 | **PASS** — assertions passed |
| V07-32 | requestId uniqueness and new logical call | 387 | **PASS** — assertions passed |
| V07-33 | Lookup must reference original requestId evidence | 399 | **PASS** — assertions passed |
| V07-34 | Timeout must not silently generate new requestId | 416 | **PASS** — assertions passed |
| V07-35 | Evidence query/completeness | 427 | **PASS** — assertions passed |
| V07-36 | Evidence append-only/source integrity | 444 | **PASS** — assertions passed |
| V07-37 | Six-layer identity map: attempt key, logicalCallId, Provider-call key (if any), requestId, same-call replay, new attempt/new call | 458 | **PASS** — assertions passed |
| V07-38 | Multiple distinct logical calls must not share a Provider call-level idempotency key | 477 | **PASS** — assertions passed |
| V07-39 | New Attempt boundary after a retry | 488 | **PASS** — assertions passed |
| V07-40 | New logical Provider call within the same Attempt | 505 | **PASS** — assertions passed |
| V07-41 | Same-call lookup / reconciliation / replay | 517 | **PASS** — assertions passed |
| V07-42 | V07-13 relation: no TaskAttempt requestId field; evidence via AttemptCallEvidence | 529 | **PASS** — assertions passed |
| V07-43 | GAP-07-02: Provider call-level idempotency key is undefined by D-07 | 544 | **PASS** — assertions passed |

**32 PASS:** V07-01, V07-02, V07-03, V07-04, V07-05, V07-06, V07-07, V07-08, V07-09, V07-10, V07-12, V07-13, V07-14, V07-15, V07-16, V07-17, V07-18, V07-29, V07-30, V07-31, V07-32, V07-33, V07-34, V07-35, V07-36, V07-37, V07-38, V07-39, V07-40, V07-41, V07-42, V07-43.

**Not eligible in this run (BLOCKED — H-C01):** V07-11, V07-19..V07-28 (11).
