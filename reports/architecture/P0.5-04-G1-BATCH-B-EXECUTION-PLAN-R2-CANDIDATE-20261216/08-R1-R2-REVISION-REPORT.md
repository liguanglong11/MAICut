# 08 — R1 → R2 Revision Report for Batch B Execution Plan (R2 CANDIDATE)

**STATUS: R2 CANDIDATE PREPARED — NOT APPROVED / NOT AUTHORIZED / NO VALIDATION EXECUTED**

| Item | Value |
|---|---|
| Revision date | 2026-12-16（Asia/Shanghai） |
| R1 source (unchanged) | `reports/architecture/P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R1-CANDIDATE-20261216/` — 9 files at published main `904de753ecf261569d6efae87862d82b1886fcdb` |
| R2 target (this candidate) | `reports/architecture/P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R2-CANDIDATE-20261216/` |
| Scope | **One** state-machine gap only: after a human rejects a SUCCEEDED candidate, how ProductionTask legally reaches the next execution without re-running/re-entering acceptance |
| Current validation status | **VAL-05 / VAL-06 / VAL-14 still NOT RUN**; **VAL-01/02 BLOCKED and VAL-03 FAIL retained**; no Batch B authorization |
| R1 protected | R1 directory and its files are untouched; R0 also untouched |

This report explains the R1→R2 change and its rationale. It is itself a **candidate**; ChatGPT review and Human decision remain outstanding. R2 does not alter any accepted plan/decision, does not authorize validation or implementation, and no tests were executed.

## 1. The R1 defect and the R2 resolution

R1 established four incompatible-looking rules at the same time:

1. a TaskAttempt in `SUCCEEDED` is terminal/immutable;
2. `AWAITING_ACCEPTANCE → OPEN` is allowed when a candidate is rejected;
3. `OPEN + SUCCEEDED` Reconcile returns `AWAITING_ACCEPTANCE`, not dispatch;
4. a retry requires a new attempt, with new attemptNo and no mutation/reuse.

**Concrete loop after rejection:** if a human rejects S (SUCCEEDED), Task goes to OPEN while S remains SUCCEEDED. Reconcile sees OPEN + latest attempt SUCCEEDED and sends it back to AWAITING_ACCEPTANCE again; there is no legal path to the next attempt. This is the single defect R2 fixes.

**R2 minimum resolution (no new TaskStatus, no new top-level aggregate):**

- Add a Task-owned **append-only `CandidateRejection` subrecord** for the rejected successful attempt (distinct from Task.status).
- Rejection is one explicit business action that records the rejection and moves AWAITING_ACCEPTANCE→OPEN atomically; it creates **no** new Attempt.
- `Reconcile` gets a distinct branch **`REJECTED_AWAITING_RETRY_DECISION`** for an OPEN Task whose current SUCCEEDED attempt has a rejection: no hint, no acceptance re-entry, no automatic retry.
- A **separate explicit retry action** creates `attemptNo+1` with `PENDING`, `retryOfAttemptId` and `createdBy`; the Task stays `OPEN`; the new attempt becomes current; `Reconcile` may then produce a `DISPATCH_HINT`.
- A new attempt's success has no rejection for that attempt, so it enters an independent acceptance flow. Old rejection is not reused.

**Not introduced:** no new `REJECTED`/`RETRYING` TaskStatus; no new queue framework; no Worker/Lease/Fencing/exactly-once implementation; no automatic retry; no authority decision for accepting roles (still VAL-09/D-09); no revocation/replacement policy change; no new Human approval gate.

## 2. R2-01 — business disposition after a human rejects a candidate

| Requirement | R2 answer |
|---|---|
| Original SUCCEEDED Attempt stays unchanged | No field of that `TaskAttempt` changes; it remains terminal `SUCCEEDED`. Only a separate `CandidateRejection` record is appended to the Task. |
| Must leave an explicit rejection/disposition record, not just change Task.status | `ProductionTask.candidateRejections: CandidateRejection[]` (append-only); each entry has `rejectionId`, `attemptId`, `rejectedAt`, `rejectedBy`, optional `reason`. It is NOT a retry flag. |
| Distinguish “reject current result” from “decide to re-execute” | Rejection = `rejectCurrentCandidate(...)` only (append record + Task→OPEN, no Attempt). Retry = separate `retryRejectedCandidate(...)` (creates next PENDING Attempt). No field `retryRequested`; the new attempt's `retryOfAttemptId` is the retry evidence. |
| No auto new Attempt without explicit retry decision | Reconciliation is read-only; it returns `REJECTED_AWAITING_RETRY_DECISION` (no hint/no acceptance) and never invokes retry. Only the explicit retry operation creates an Attempt. |
| Reconcile must not repeat rejected result into acceptance | The Reconcile matrix branch for current `SUCCEEDED` with a CandidateRejection is `REJECTED_AWAITING_RETRY_DECISION`, not `AWAITING_ACCEPTANCE`; all later calls return that, never acceptance re-entry. |
| Repeat rejection does not duplicate record/state | One rejection per `(taskId, attemptId)`; repeating the same reject returns the existing `CandidateRejection` and changes nothing (sequential data/contract idempotency). |

**Minimal record decision:** put the append-only list on ProductionTask rather than introduce a new top-level aggregate. Exact field/method names are candidate design; the required semantics above are what is proposed for review. No new TaskStatus is added.

## 3. R2-02 — legal retry path

`retryRejectedCandidate(taskId, retryOfAttemptId, actor)` is the separate explicit retry operation. Its candidate guard/transaction (also in `04` §1.2–1.3):

1. Requires Task `OPEN`, referenced current attempt `SUCCEEDED` with a `CandidateRejection`, no accepted result. Retry without a prior rejection is invalid.
2. In one business-store transaction creates exactly one new `TaskAttempt`: `attemptNo = max(attemptNo)+1`, `status = PENDING`, `createdBy = actor`, `retryOfAttemptId = rejectedAttemptId`.
3. Task stays `OPEN`; the new attempt is current by being the highest attemptNo. There is **no `RETRYING` TaskStatus**.
4. Reconcile for new `OPEN`+`PENDING` returns `DISPATCH_HINT`; the old rejected SUCCEEDED attempt is never dispatched/re-executed.
5. Old Attempt stays SUCCEEDED/immutable, its CandidateRejection stays; `retryOfAttemptId` is unique so a repeat retry returns the existing new attempt (no duplicate).
6. If retry transaction fails/interrupted before commit: no new Attempt exists, Task remains OPEN with rejection, no retry-only Task state, no hint; original state consistent. Explicit retry may be attempted again later.
7. Once new attempt becomes `SUCCEEDED` with no rejection for **that** attempt, Task may enter AWAITING_ACCEPTANCE and that candidate proceeds independently through D-09; old rejection does not block it or carry old acceptance.

**Why no TaskStatus change:** `OPEN` already covers “not accepted, not awaiting acceptance”; rejection is represented by the append-only record and the Reconcile decision. Adding REJECTED/RETRYING would add states without new lifecycle authority and could create more illegal transitions. State set stays `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED`. R1's other rules remain intact.

**Known boundary (not expanded):** these are sequential data/contract semantics in Batch B only. No proof of multi-worker concurrent claim, lease/fencing, stale-worker write rejection or exactly-once is added; those remain VAL-07/VAL-08.

## 4. R2-03 — Reconcile matrix coverage

The R2 matrix in `04` §1.3 now makes these cases explicit (and `05` §1.2 provides cases):

| Situation | R2 Reconcile behavior |
|---|---|
| Current SUCCEEDED, no rejection, awaiting first acceptance | `AWAITING_ACCEPTANCE` — acceptance flow, no re-execution |
| Current SUCCEEDED **rejected**, no retry decision | `REJECTED_AWAITING_RETRY_DECISION` — no hint, no acceptance re-entry; no auto Attempt |
| Rejected + explicit retry | separate explicit operation creates one new PENDING Attempt; old SUCCEEDED untouched; new attempt current |
| New Attempt PENDING | `DISPATCH_HINT` for new attempt's `(taskId, attemptNo)` only |
| Old SUCCEEDED + new Attempt exists | evaluate **only** highest attemptNo; old never dispatched/entered acceptance |
| Repeated reject / repeated retry | idempotent: same record/attempt returned; no duplicate record/Attempt, no repeated state change |
| Retry creation fails/interrupted | transaction rollback; no new Attempt, Task remains OPEN+rejected; no RETRYING state; no hint; retry may be re-attempted |
| Old attempt rejected, new attempt succeeds | new success enters independent acceptance; old rejection not reused; no acceptance bypass |
| New Attempt FAILED / UNKNOWN | FAILED → `RETRY_POLICY_REQUIRED`; UNKNOWN → `MANUAL_RECONCILIATION`; neither auto-retries; old not reused |
| Rejection inconsistent with Task status | `INCONSISTENT`; no dispatch/acceptance; manual correction |

No blanket re-enqueue: only `OPEN`+current `PENDING` can get a fresh delivery hint. All other Task/Attempt combinations are as in the table; invalid combinations are `INCONSISTENT`. Reconcile remains a pure read-only decision function.

## 5. R2-04 — new tests and status

- Adds **12 new cases V05-RJ-01..12** to `05` §1.2; each has test target, input state, operation, expected state and acceptance criterion.
- Covers every required scenario: old SUCCEEDED immutable; reject-only no new Attempt; explicit retry creates exactly one; attemptNo+1; PENDING can Reconcile-hint; rejected old never re-dispatched; repeat reject/retry; retry transaction failure consistency; new attempt success independent acceptance; old/new current selection; new failure; invalid operations; multi-cycle numbering.
- Total proposed cases = R1 52 + R2 12 = **64**, all **NOT RUN**. No PASS claimed. No test was written/executed by this task.
- R2 does not alter R1's concurrency boundary: none of these tests prove multi-worker concurrency/lease/fencing/exactly-once; those belong to VAL-07/08.

## 6. Files changed / R1→R2 diff summary

R1 is a separate immutable published package. R2 is a copy-and-revise candidate. The following is line-level scale (Python SequenceMatcher, not exact `git diff`):

| R2 file | R1 lines → R2 lines | added / deleted | Change purpose |
|---|---:|---:|---|
| `00-README.md` | 50 → 55 | +13 / −8 | R2 banner; R1/R0 retention; R2 focus; revision reports renumbering; state-machine summary |
| `01-EXECUTION-PLAN.md` | 108 → 109 | +3 / −2 | R2 targeted addition to design direction; R2 candidate status |
| `02-EXECUTION-CARDS-VAL-05-06-14.md` | 131 → 133 | +5 / −3 | R2 VAL-05 addition; mandatory V05-RJ cases; CandidateRejection field checks |
| `03-DOMAIN-MODEL-AND-RELATIONSHIPS.md` | 252 → 309 | +73 / −16 | CandidateRejection subrecord, createdBy/retryOfAttemptId, state-guard edits and R2 lifecycle |
| `04-INTERFACE-CONTRACTS.md` | 239 → 264 | +34 / −9 | reject/retry operations, R2 decision branch, matrix rows, transaction/idempotency rules |
| `05-TEST-SCENARIOS-AND-ACCEPTANCE-MATRIX.md` | 129 → 151 | +26 / −4 | V05-RJ-01..12; acceptance rows; total 64 |
| `06-HUMAN-DECISIONS-RISKS-EFFORT.md` | 150 → 156 | +9 / −3 | R2 note (no new Human decision), rejection/retry risks, estimate unchanged |
| `07-CANDIDATE-02-CONSISTENCY-CHECK.md` | 84 → 94 | +14 / −4 | R2 consistency section and baseline note |
| `08-R1-R2-REVISION-REPORT.md` | new | new | this report |
| `09-R0-R1-REVISION-REPORT.md` | carried from R1 `08-R0-R1-REVISION-REPORT.md` 148 → 150 | +2 / −0 | renumbered in R2 to avoid duplicate 08; content = R1 report plus carry/renumber note |

**File-number decision:** R1's revision report was `08-R0-R1-REVISION-REPORT.md`; R2 adds the required `08-R1-R2-REVISION-REPORT.md`, so the retained report is numbered **09** in the R2 package only. The original R1 directory is unchanged and still has it as 08. All R2 README/cross references to these report numbers were checked.

**R2 R1 source baseline:** all 9 R1 file SHA-256s at main `904de…` were read and unchanged. No R0 or R1 file was modified. No CANDIDATE-02/HDR/decision-register/A-R/Batch A/history result was modified. No validation or code change occurred.

## 7. Human Decisions status

- **No new Human decision; no existing decision changed.**
- R1 current questions remain **H-B01** (four-state task vocabulary recommendation; no new `EXPIRED`) and **H-B03** (enumerated, dated Provider migration exception with migration owner).
- **H-B02** record immutability vs business revocation/replacement remains a deferred/non-blocking separation, not a new decision; **H-B04** acceptor-role authority remains deferred to VAL-09/D-09.
- R2's `CandidateRejection` and explicit retry semantics are **candidate design proposals within the existing VAL-05/VAL-06 design review**, not approved business rules. No new gate is added; H-06 Batch B authorization remains **not granted**.
- Rejection/retry design does not change D-05, D-06, D-09 or D-14. AcceptedTaskResult still exists only through D-09 QC+Human acceptance; rejection is not acceptance; `retryOfAttemptId`/new attempt success is not acceptance by itself.

## 8. Validation state and boundary

- **No VAL executed; VAL-05/VAL-06/VAL-14 remain NOT RUN.** No new validation result/status; no old result altered. VAL-01/02 BLOCKED and VAL-03 FAIL remain.
- No code, Schema, DB, Redis, config, dependency or env changes; no prototype/test file; no real Provider/API/Key; no production data/assets.
- No Batch B/C–F or P0.5-05 start; no Tailscale/Funnel/Serve/NAS/network operation; no PR/tag/merge. Only candidate documentation in the new R2 directory (and its publication).
- After publication: stop for ChatGPT independent review and Human decision. R2 does not represent acceptance or Batch B authorization.
