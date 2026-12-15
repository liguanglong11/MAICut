# 10 — R2 → R3 Revision Report for Batch B Execution Plan (R3 CANDIDATE)

**STATUS: R3 CANDIDATE PREPARED — NOT APPROVED / NOT AUTHORIZED / NO VALIDATION EXECUTED**

| Item | Value |
|---|---|
| Revision date | 2026-12-16（Asia/Shanghai） |
| R2 source (unchanged) | `reports/architecture/P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R2-CANDIDATE-20261216/` — 10 files at published main `7e6397b3fbbac8e221284977a5f3325ffecf3c77` |
| R3 target | `reports/architecture/P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R3-CANDIDATE-20261216/` |
| Scope | **One** issue only: idempotent-replay precedence for `rejectCurrentCandidate` and `retryRejectedCandidate` |
| Current status | **VAL-05 / VAL-06 / VAL-14 still NOT RUN**; **VAL-01/02 BLOCKED and VAL-03 FAIL retained**; no Batch B authority |
| R2 protected | R2 directory and all 10 files untouched. R0/R1 also untouched. |

This report explains the targeted R2→R3 change. It is a candidate document, not an acceptance or authorization. No validation, test, prototype or production change occurred.

## 1. R2 problem and R3 resolution

R2 already said that repeated reject/retry should be idempotent and that `expectedRevision` is a request input. However, the operation descriptions started with "permitted only for `AWAITING_ACCEPTANCE` + current SUCCEEDED" (reject) and "permitted only for `OPEN` + current SUCCEEDED ..." (retry). After a successful first request those conditions are no longer true:

- a successful reject changes Task to `OPEN` and advances the revision; a repeat would fail a state/revision guard instead of returning the original `CandidateRejection`;
- a successful retry creates a newer attempt and changes the revision; the old attempt is no longer current, so a repeat would fail those guards instead of returning the original new `TaskAttempt`.

**R3 fix:** specify that an existing idempotent result is looked up and returned **before** `expectedRevision` and business-state/current-attempt guards. The R2 object/state model is unchanged; only the processing order and conflict transaction semantics are made explicit.

## 2. R3-01 — explicit keys and replay priority

| Operation | Operation-scoped idempotency key | Original result |
|---|---|---|
| `rejectCurrentCandidate` | `("reject", taskId, attemptId)` — the `(taskId, attemptId)` key within the reject namespace | existing `CandidateRejection` for that attempt |
| `retryRejectedCandidate` | `("retry", taskId, retryOfAttemptId)` — the `(taskId, retryOfAttemptId)` key within the retry namespace | existing TaskAttempt with that `retryOfAttemptId` |

The operation name namespaces the key so an identical ID pair cannot collide across the two operations. The durable result record is the idempotency evidence; no new domain aggregate is required.

- If the corresponding result already exists, a matching replay returns **the original record**, not a state error.
- Reject replay is not refused because Task is now `OPEN` instead of `AWAITING_ACCEPTANCE`, or because the current revision differs.
- Retry replay is not refused because the old SUCCEEDED attempt is no longer current/latest, or because the current revision differs.
- A matching replay performs no write: no new CandidateRejection, no new TaskAttempt, no state/timestamp/revision change and no queue hint.

## 3. R3-02 — required order for both operations

1. Derive the operation-scoped idempotency key and **query the durable result first** — before `expectedRevision`, Task-status, current-attempt or other business guards.
2. If a result exists, compare canonical request fields **excluding `expectedRevision`**:
   - reject: operation + taskId + attemptId + rejectedBy actor + `reason` (canonical absent/present distinction);
   - retry: operation + taskId + retryOfAttemptId + createdBy actor.
3. Matching fingerprint → return the original result (`created:false`), without executing or changing state.
4. Same key but conflicting request fields → explicit `IDEMPOTENCY_CONFLICT`; no overwrite, no new record/attempt, no state change. (`expectedRevision` and business guards are not evaluated for this conflict response.)
5. No existing result → only then check `expectedRevision` (otherwise `STALE_REVISION`, no write) and the normal operation preconditions.
6. All pass → execute in **one business-Store transaction**: re-check the idempotency key at write time, re-check expected revision and preconditions, then write. Reject appends CandidateRejection + sets Task OPEN; retry inserts exactly one new `PENDING` TaskAttempt with `attemptNo=max+1`, `retryOfAttemptId`, `createdBy` (Task stays OPEN). If the write-time recheck finds a result, return it (matching) or conflict; never duplicate.

**Transaction consistency:** lookup/compare/write must be covered by one atomic unit or an atomic compare-and-insert guarded by a unique key. A separate "not found" read followed by an unchecked write is insufficient. Failure before commit leaves no partial record/state: for rejection no rejection-without-status or status-without-record; for retry no new Attempt and no `RETRYING` TaskStatus. No multi-worker concurrency/lease/fencing/exactly-once claim is made; Batch B stays at sequential data/contract level.

**Why `expectedRevision` is excluded from the fingerprint:** it is a first-execution precondition. R3 tests explicitly replay with the original (now stale) revision; replay with a changed revision value but identical semantic payload is still a replay, not a conflict. If the first request is new (no result), the normal guard still rejects a stale revision.

## 4. R3-03 — added tests

Adds **7 new cases V05-RJ-13..19** in `05` §1.3; each has test target, input state, operation, expected state and acceptance criterion:

- **RJ-13**: reject replay after Task is OPEN and revision is stale → original CandidateRejection returned.
- **RJ-14**: retry replay after old attempt is no longer current (new attempt exists/SUCCEEDED) and revision is stale → original TaskAttempt returned.
- **RJ-15**: repeated reject replay never duplicates CandidateRejection.
- **RJ-16**: repeated retry replay never duplicates TaskAttempt.
- **RJ-17**: same key with conflicting request fields (different rejectedBy/reason; different retry actor) → `IDEMPOTENCY_CONFLICT`, original preserved.
- **RJ-18**: a genuine first request still enforces `expectedRevision` and business preconditions; guard failure writes nothing.
- **RJ-19**: write-time transaction recheck of the key after a simulated interleaving returns existing/conflict, never duplicates or partially writes (contract-level only, not concurrency proof).

**Total proposed cases: R1 52 + R2 12 + R3 7 = 71, all NOT RUN.** No PASS is claimed and no test was executed.

## 5. Files changed and R2→R3 diff summary

R3 is a copy-and-revise candidate; R2 is untouched. Line-level scale (Python SequenceMatcher, not an exact git diff):

| R3 file | R2 lines → R3 lines | added / deleted | Purpose |
|---|---:|---:|---|
| `00-README.md` | 55 → 54 | +12 / −13 | R3 status/scope, file 10 index, 10/08/09 reading path; duplicate old revision paragraph removed |
| `01-EXECUTION-PLAN.md` | 109 → 110 | +3 / −2 | R3 candidate heading and R3 idempotent-replay bullet |
| `02-EXECUTION-CARDS-VAL-05-06-14.md` | 133 → 135 | +5 / −3 | R3 VAL-05 addition; mandatory V05-RJ-13..19 |
| `03-DOMAIN-MODEL-AND-RELATIONSHIPS.md` | 309 → 330 | +26 / −5 | R3 replay-order invariants; records/fields/status unchanged |
| `04-INTERFACE-CONTRACTS.md` | 264 → 301 | +45 / −8 | R3 §1.2.1 protocol; guards qualified as no-result-only; tests pointer |
| `05-TEST-SCENARIOS-AND-ACCEPTANCE-MATRIX.md` | 151 → 168 | +21 / −4 | V05-RJ-13..19; acceptance row; total 71 |
| `06-HUMAN-DECISIONS-RISKS-EFFORT.md` | 156 → 159 | +5 / −2 | R3 no-new-decision note and replay risk; no decision change |
| `07-CANDIDATE-02-CONSISTENCY-CHECK.md` | 94 → 101 | +10 / −3 | R3 baseline pointer and §9 consistency notes |
| `08-R1-R2-REVISION-REPORT.md` | unchanged | 0 | R2 history report, preserved exactly |
| `09-R0-R1-REVISION-REPORT.md` | unchanged | 0 | R1 history report, preserved exactly |
| `10-R2-R3-REVISION-REPORT.md` | new | new | this report |

**Unchanged content:** all R2 rejection/retry semantics (`CandidateRejection`, separate explicit retry, attemptNo+1, Reconcile matrix, `REJECTED_AWAITING_RETRY_DECISION`), all R1 and R2 historical content, D-05/D-06/D-07/D-08/D-09/D-14, Batch B scope (VAL-05/06/14), and the sequential/concurrency boundary. **No new field, TaskStatus, top-level object or Human decision** was introduced in R3.

## 6. Consistency and boundary check

- R3 does not alter CANDIDATE-02, HDR, decision-register, Batch A, A-R or any historical result; CANDIDATE-02 SHA `1f6fa3…b12a`, HDR `0309e8…fcfb4`, decision-register `18afd1…facef` remain.
- R0, R1 and R2 directories/files remain unchanged. R2 main `7e6397b3…` is the R3 preparation baseline; no PR/tag or unrelated change was created.
- **Human Decisions:** no R3 item added or changed. Current H-B01 (four-state vocabulary) and H-B03 (Provider migration exception) remain; H-B02/H-B04 remain non-blocking/deferred as in R2. H-06 authorization is not granted.
- No new gate. No Worker/Lease/Fencing/exactly-once implementation, no production code/Schema/DB/Redis/config/dependency/env change, no provider/API key/data/material use. No VAL, test, prototype or Batch B/C–F/P0.5-05 started.
- **Still open:** only ChatGPT independent review and Human decisions remain; this specified R2 idempotency gap is closed in the candidate design. All validations remain NOT RUN.
