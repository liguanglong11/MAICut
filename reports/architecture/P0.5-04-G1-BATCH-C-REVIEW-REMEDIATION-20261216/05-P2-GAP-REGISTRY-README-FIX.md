# 05 — P2 GAP Registry and README Consistency Fix

## GAP-09-01 restored from R4 definition

`research/g1-batch-c/src/gaps-decision-resumed.ts` previously omitted GAP-09-01 (it contained only six entries). It now contains the complete still-OPEN set with exact IDs and `status:'OPEN'`:

`GAP-07-02`, `GAP-09-01`, `GAP-09-02`, `GAP-09-03`, `GAP-09-04`, `GAP-09-05`, `GAP-10-01`.

Restored GAP-09-01 content (R4 `04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md` §3):

- `AcceptedTaskResult` has no reason field; `CandidateRejection.reason` is optional; the original VAL-09 criterion requires acceptedAt/By/**理由齐全** and who/when/why.
- R1's test-only, append-only `AcceptanceDecision` candidate (not production schema/TaskAttempt field) covers ACCEPT and REJECT: required non-empty `reason` for both, ActorRef/UTC/task/attempt/QC/output fields, 1:1 `acceptedResultId` or existing `candidateRejectionId`, one source of truth/no duplicate rejection, uniqueness/idempotency/append-only.
- This still requires ChatGPT/Human design review; unresolved → **BLOCKED**, not PASS; no criterion lowered.

`GAP-09-01` is still **OPEN**. No gap status changed; `GAP-09-05` residual risk is not accepted. `GAP-07-01` was not added: R4's OPEN snapshot does not list it (its prior concern was addressed by the retained AttemptCallEvidence candidate); we did not invent a status change.

## README fix

`research/g1-batch-c/README-DECISION-RESUMED.md` previously said `src/gaps.ts — explicit OPEN record for GAP-07-02/09-01..05/10-01`. It now points to the actual active registry:

`src/gaps-decision-resumed.ts — active explicit OPEN record for GAP-07-02 / GAP-09-01..05 / GAP-10-01 (7 gaps)`, noting `src/gaps.ts` is the older single-gap historical file.

## Import/reference consistency

- `tests/val07.test.ts` imports `../src/gaps` for the legacy GAP-07-02 assertion (unchanged).
- `tests/val09.test.ts` and `tests/val10.test.ts` import `../src/gaps-decision-resumed` (the active 7-gap registry).
- `evidence/gap-registry-check.json` records: ids, all `OPEN`, GAP-09-01 presence/terms, README active pointer, imports.
- No GAP closed, no new decision inferred, no report status changed by the documentation fix.
