# 02 — G1-VAL-05 Validation Report — D-05 (Batch B, executed 2026-12-16)

## Result

**G1-VAL-05 — PASS (Batch B scope) — 36/36 cases PASS.**

| Case group | Count | Pass | Fail | Not run/skipped |
|---|---:|---:|---:|---:|
| V05-DOC (design review evidence) | 5 | 5 | 0 | 0 |
| V05-POC (isolated queue-loss/POC) | 12 | 12 | 0 | 0 |
| V05-RJ (rejection/explicit retry/idempotent replay) | 19 | 19 | 0 | 0 |
| **Total** | **36** | **36** | **0** | **0** |

This PASS is **test-only Batch B evidence**, not a production implementation or a next-batch authorization. It is submitted for ChatGPT independent review and Human acceptance. It does not change or rejudge VAL-01/02 (BLOCKED), VAL-03 (FAIL) or any other historical result.

## 1. Authorization, preconditions and accepted design

- Authority: H-06 Batch B execution authorized by the Human on 2026-12-16, **VAL-05 only within this report** (G1); see [Human Decision and Acceptance Record](01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md).
- Accepted plan: R3 final execution plan at `d390d10e…` (R3 files/ hashes unchanged); accepted CANDIDATE-02 and HDR D-05 untouched.
- Required D-05 design review: the Human accepted R3 as final plan and confirmed H-B01 (the R3 ProductionTask/TaskAttempt states and rejection/retry mechanism); this is recorded as D-05 design sign-off in the decision record. No additional waiver is needed for that gate.
- Entry conditions: CANDIDATE-02/HDR present; A-R execution report exists (complete), with historical VAL-01/02 BLOCKED not promoted; H-06 granted; H-B01 accepted; no additional gate. No historical record was modified.
- Execution: test-only in `research/g1-batch-b/` (archived snapshot under [test-only workspace](evidence/test-only-workspace/README.md)); synthetic data; in-memory store; no real queue/Redis/Provider/credential/production data.

## 2. Design review (V05-DOC-01..05) — the executed design artifact

The reviewed design is [VAL-05-DESIGN-CONTRACT.md](evidence/test-only-workspace/design/VAL-05-DESIGN-CONTRACT.md), implementing accepted R3 `03`/`04` (not changing it).

| Case | What was checked | Result |
|---|---|---|
| V05-DOC-01 | Ownership matrix: every concept has one authoritative owner/writer; queue is not business truth | PASS |
| V05-DOC-02 | Task/Attempt state machines + guarded sequence; queue states absent; worker/queue cannot write Accepted | PASS |
| V05-DOC-03 | Crash/queue-loss: at-least-once/non-durable hints, Reconcile from store, blanket re-enqueue rejected, D-07 outbox gap explicit | PASS |
| V05-DOC-04 | Field-write/actor matrix: immutable/append-only fields, guarded writes, forbidden writers | PASS |
| V05-DOC-05 | Proposal-to-D-05 mapping; H-B01 acceptance, H-B02/H-B04 boundary, no waiver, six DOC conflicts unfixed | PASS |

Evidence: the design document and its five executable content checks in [val05-doc.test.ts](evidence/test-only-workspace/tests/val05-doc.test.ts). These are document-review checks, not a claim that production code exists.

## 3. Isolated POC evidence (V05-POC-01..12)

**Method:** in-memory business store (`src/store.ts` in the test-only snapshot), a stub queue of `{taskId, attemptNo}` hints only, synthetic tasks/attempts/results, no production service/Redis/network. `Reconcile()` reads the business store only and is pure. Vitest file: [val05.test.ts](evidence/test-only-workspace/tests/val05.test.ts).

| Case | Observed result | Status |
|---|---|---|
| V05-POC-01 | After queue clear, only `OPEN`+PENDING T1 gets dispatch hint (same taskId:attemptNo); T2→AWAITING_ACCEPTANCE; T3→ALREADY_ACCEPTED with one result; T4→MANUAL_RECONCILIATION; T5→RETRY_POLICY_REQUIRED; T6→NO_ACTION; snapshot unchanged | PASS |
| V05-POC-02 | Queue ACK/done removed with no acceptance action: Task stays OPEN, attempt PENDING, no Accepted | PASS |
| V05-POC-03 | Sequential duplicate delivery/request: duplicate Task attempt creation rejected by `(taskId,attemptNo)`; count stays one (data-level only; no concurrency claim) | PASS |
| V05-POC-04 | Orphan hints for missing task/attempt ignored; no Task/Attempt/Accepted synthesized | PASS |
| V05-POC-05 | No earlier queue entry needed: Reconcile yields hint for OPEN+PENDING from store; awaiting/accepted not dispatched | PASS |
| V05-POC-06 | Serialize/reload business store after dropping queue/caches: all states and accepted survive; accepted remains ALREADY_ACCEPTED | PASS |
| V05-POC-07 | SUCCEEDED attempt is not acceptance; direct Task→ACCEPTED without D-09 transaction rejected; no Accepted created | PASS |
| V05-POC-08 | Terminal attempt cannot mutate; attemptNo cannot be reused; old attempt unchanged | PASS |
| V05-POC-09 | `MAICUT_DATA` fresh mktemp path; `NODE_ENV=test`; `BATCHB_NETWORK_DISABLED=1`; no server started | PASS |
| V05-POC-10 | Reconcile twice returns identical DISPATCH_HINT; no new Task/Attempt/Accepted | PASS |
| V05-POC-11 | Ineligible combinations yield zero dispatch hints (awaiting, accepted, unknown, failed, running, no-attempt, inconsistent); accepted preserved; pure | PASS |
| V05-POC-12 | FAILED+explicit policy new attemptNo; FAILED without decision no new attempt/no hint; UNKNOWN manual only, no auto retry | PASS |

**Pass criteria mapping (CANDIDATE-02):**

1. Business store is sole source of truth — ownership matrix; store/in-memory tests; no queue-derived status. **Met.**
2. Queue is delivery/scheduling only; queue loss can be rebuilt from store; accepted not lost — POC-01/05/06/10; **met**. The known D-07 outbox gap is explicitly recorded, not hidden.
3. Queue done never creates Accepted; only D-09 completes acceptance — POC-02/07 and state guards; **met**.
4. State/timing diagrams reproducible entry/precondition; design has guards — V05-DOC-02; **met**.
5. Isolated-prototype assertions pass — 31/31 executable VAL-05 cases; **met**.

**Failure triggers observed:** none. No queue-as-truth, no queue loss of task/accepted, no acceptance synthesis, no production data touched.

## 4. Rejection / explicit retry / idempotent replay coverage (V05-RJ-01..19)

- V05-RJ-01..12: rejection is append-only and leaves SUCCEEDED immutable; no new Attempt until explicit retry; `attemptNo+1` PENDING/retryOfAttemptId/createdBy; old SUCCEEDED never re-dispatched; repeated reject/retry idempotent; transaction failure leaves consistent OPEN+rejected; new success has independent acceptance path; invalid operations have no side effects; multiple cycles monotonic.
- V05-RJ-13..19: operation-scoped idempotency lookup precedes Task-state/current-attempt/`expectedRevision` guards; original CandidateRejection/TaskAttempt returned on replay; same-key changed fields → `IDEMPOTENCY_CONFLICT` without overwrite; first request still checked; write-time recheck returns existing instead of duplicate; all are sequential data-level only.
- Exact result table: [validation-summary.json](evidence/validation-summary.json) (71 rows). Raw test output: [vitest-full-results.json](evidence/vitest-full-results.json) and [vitest-full-run.log](evidence/vitest-full-run.log).

## 5. Boundaries and not claimed

- **Not claimed:** multi-worker concurrent claim, lease/fencing correctness, stale-worker rejection, full exactly-once, D-07 outbox/durability, D-08 implementation, D-09 acceptance implementation, D-10 recovery, production schema/migration/adapter. Those remain future/other validations.
- No real Provider call; no shared API key; no dependency/environment change; no production code/DB/data/config change. Batch B does not authorize Batch C/D/E/F or P0.5-05.
- Validation was performed after the Human acceptance record; intermediate test-harness assertion corrections are retained in [development-iterations](evidence/development-iterations/). The final canonical run is `success=true`, 71/71 PASS.

## 6. Evidence references

- [Validation summary (71 cases)](evidence/validation-summary.json) · [raw Vitest JSON](evidence/vitest-full-results.json) · [verbose log](evidence/vitest-full-run.log) · [environment/command record](evidence/environment.json)
- [VAL-05 design contract](evidence/test-only-workspace/design/VAL-05-DESIGN-CONTRACT.md) · [test-only source snapshot](evidence/test-only-workspace/)
- [Full evidence index and integrity](06-EVIDENCE-INDEX-AND-INTEGRITY.md)

**VAL-05 result: PASS within the authorized Batch B test-only scope; awaiting ChatGPT review and Human acceptance.**
