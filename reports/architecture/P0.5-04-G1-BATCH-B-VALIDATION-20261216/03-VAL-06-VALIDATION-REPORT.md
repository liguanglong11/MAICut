# 03 — G1-VAL-06 Validation Report — D-06 (Batch B, executed 2026-12-16)

## Result

**G1-VAL-06 — PASS (Batch B/test-only schema scope) — 19/19 cases PASS.**

| Case IDs | Count | Pass | Fail | Skipped |
|---|---:|---:|---:|---:|
| V06-01..19 | 19 | 19 | 0 | 0 |

All required HDR D-06 concepts are represented; invalid objects and illegal transitions were rejected by the executable candidate schema/state checker or the in-memory repository boundary. This is test-only schema evidence, not a production schema/migration or a D-07/D-08 runtime guarantee.

## 1. Preconditions/authority

- Human H-06 Batch B authorization (2026-12-16), only VAL-05/06/14; accepted R3 final plan; HDR D-06 unchanged.
- VAL-06 precondition: D-05 design review passed or Human waiver. The [Human Decision and Acceptance Record](01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md) records the Human acceptance of the R3 VAL-05 design/H-B01 state model as the D-05 design sign-off. No separate waiver document is required or claimed.
- CANDIDATE-02/HDR D-06 intact; previous results untouched (VAL-01/02 BLOCKED, VAL-03 FAIL remain).

## 2. Method and test artifact

- Test-only TypeScript/Zod v3.25.76 types in [model.ts](evidence/test-only-workspace/src/model.ts); in-memory repository in [store.ts](evidence/test-only-workspace/src/store.ts); tests in [val06.test.ts](evidence/test-only-workspace/tests/val06.test.ts).
- No production schema, database, migration, validation report or existing code changed. `src/schema/document.ts` etc. untouched.
- 19/19 V06 cases run in the canonical full suite (and all 71 cases pass; see [validation summary](evidence/validation-summary.json)).
- Vitest 2.1.9 / TypeScript 5.9.3 / Node v20.19.5; typecheck exit 0; temp `MAICUT_DATA`, synthetic fixtures; no network/credential.

## 3. HDR-required concept → candidate field mapping

| HDR concept | Candidate field (R3 03) | Test evidence |
|---|---|---|
| ProductionTask: id, objective, input refs, status, creator, priority | `taskId`, `goal`, `inputRefs`, `status`, `createdBy`, `priority` | V06-01, 02, 16 |
| TaskAttempt: taskId+attemptNo, worker, lease, start/end, error, rendererVersion, cost, outputRef | `taskId`, `attemptNo`, `workerId`, `lease`, `startedAt`, `finishedAt`, `error`, `rendererVersion`, `cost`, `outputRef` | V06-01, 02, 11, 12, 16 |
| AcceptedTaskResult: taskId, attemptId, outputRef, hash, acceptedAt, acceptedBy, qc | `taskId`, `attemptId`, `outputRef`, `hash`, `acceptedAt`, `acceptedBy`, `qc` | V06-01, 02, 06, 08, 17 |

The mapping is exported in `HDR_FIELD_MAP` in the test-only model and asserted by V06-16. Candidate additions (`schemaVersion`, `revision`, `resultId`, `retryOfAttemptId`, `createdBy`, `candidateRejections` etc.) are labelled candidate; no HDR responsibility removed.

## 4. Case-by-case outcome (actual assertions)

| Group | Cases | Outcome |
|---|---|---|
| Valid objects / field presence | V06-01, 02 | PASS: valid minimal three objects accepted; every required evidence field removal rejected with field-specific Zod issue |
| Type/enum/finite/hash rules | V06-03, 08 | PASS: bad status, non-positive attemptNo, negative priority, invalid timestamp, invalid SHA, negative bytes, schemaVersion mismatch rejected; accepted hash equals outputRef sha256 |
| Uniqueness/references | V06-04, 05, 07, 09, 18 | PASS: global taskId unique; `(taskId,attemptNo)` unique; cross-task same attemptNo allowed; missing task/attempt rejected; different-task/FAILED/PENDING/missing attempt rejected; duplicate accepted ≤1 per task/attempt; repo boundary enforces cross-record rules beyond Zod |
| Task state machine | V06-10, 13, 14 | PASS: only four-state table edges allowed; `EXPIRED` invalid; cancel guards; deadline is attribute not auto EXPIRED; UNKNOWN cannot be accepted/resolved/retried automatically |
| Attempt state machine | V06-11, 12 | PASS: terminal→non-terminal and PENDING→SUCCEEDED rejected; no Accepted attempt state; arbitrary immutable patch rejected; FAILED retry creates monotonic new attemptNo, old untouched |
| Immutability / edit guards | V06-15 | PASS: taskId/goal/inputRefs/createdBy/createdAt, attempt identity and accepted record mutation rejected; allowed priority patch increments revision; timestamps must be UTC |
| Acceptance atomicity / attribution | V06-16, 17, 19 | PASS: accepted references the right task/attempt; no ACCEPTED without AcceptedTaskResult; accepted insert + Task ACCEPTED are atomic; immutability does not enable revocation; HDR map covered |
| Count/ID self check | V06-19 | PASS: all 19 V06 IDs present and runnable |

## 5. Invalid and edge behavior explicitly observed

- V06-02: missing required fields are not silently defaulted for required evidence; each rejected with the requested field path. Candidate defaults (`priority` default 0, `candidateRejections` empty array) are explicitly marked defaults, not evidence fields.
- V06-07: an AcceptedTaskResult cannot point to a different task's attempt, a FAILED/PENDING attempt, or a missing attempt. Reference integrity is enforced in the in-memory repository, not only by Zod.
- V06-09: duplicate acceptance for same task/attempt rejected/returns existing; accepted count remained ≤1.
- V06-10/11: illegal transitions 100% rejected; task status `EXPIRED` is not in the enum; also enforced by a pure transition checker.
- V06-17: `AWAITING_ACCEPTANCE → ACCEPTED` without an accepted record is rejected; valid path creates both record and status atomically; record immutability does not imply business revocation/replacement policy (H-B02 remains undecided).
- No `AcceptedTaskResult` from SUCCEEDED alone; no attempt-level ACCEPTED/rejected state.

## 6. Not claimed / limits

- Schema validation is candidate/test-only; no production migration, DB unique index or runtime enforcement in production is implemented or proven.
- VAL-06 does not validate multi-worker concurrency, lease/fencing or exactly-once; those remain VAL-07/VAL-08. It does not decide accepting-role authority (H-B04 → VAL-09/D-09) or business revocation/replacement (H-B02 not in Batch B).
- A passed schema check is not production readiness; all acceptance decisions remain with Human/ChatGPT review.
- Intermediate test-harness failures and their correction are retained in [development-iterations](evidence/development-iterations/); the final canonical run is 71/71 PASS with 0 failed/skipped.

## 7. Evidence

- [val06.test.ts source](evidence/test-only-workspace/tests/val06.test.ts) · [model.ts](evidence/test-only-workspace/src/model.ts) · [store.ts](evidence/test-only-workspace/src/store.ts)
- [validation-summary.json](evidence/validation-summary.json) · [vitest-full-results.json](evidence/vitest-full-results.json) · [vitest-full-run.log](evidence/vitest-full-run.log)
- [evidence index and integrity](06-EVIDENCE-INDEX-AND-INTEGRITY.md) · [Human decisions](01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md)

**VAL-06 result: PASS within the authorized Batch B test-only schema scope; awaiting ChatGPT review and Human acceptance.**
