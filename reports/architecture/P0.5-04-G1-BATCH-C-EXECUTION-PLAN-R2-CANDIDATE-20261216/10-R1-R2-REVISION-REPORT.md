# 10 — R1→R2 Revision Report — Batch C Execution Plan (2026-12-16)

**R2 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN. R0 and R1 are preserved historical candidates.**

## 1. Baseline and scope of this finite revision

- **R1 preserved**: branch `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216`, head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`, directory `reports/architecture/P0.5-04-G1-BATCH-C-EXECUTION-PLAN-R1-CANDIDATE-20261216/`. No R1 file modified. **R0 preserved**; main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` unchanged.
- Baseline authority (unchanged): CANDIDATE-02 SHA-256 `1f6fa3e2…b12a`, its Human Acceptance Record `15b51b67…4293`; HDR `0309e8db…fb4`; decision-register `18afd103…acef`; Batch B R3/validation/remediation/acceptance; VAL-06 PASS + Human accepted. No accepted decision changed.
- This R2 is limited to **R2-01 (VAL-07 identity/idempotency key)**, **R2-02 (VAL-10 Item acceptance/BatchSummary mapping)**, **R2-03 (VAL-09 AcceptanceDecision idempotency contract)**. **VAL-08 has no R2 change**: the file `03-VAL-08-LEASE-FENCING-PLAN.md` is retained **verbatim from R1** (same content/SHA; heading still says R1 — explicitly unchanged, not a new R2 revision). R1 H-C01/H-C02/H-B04/H-B02 all remain OPEN, H-06 remains NOT GRANTED.

## 2. R2-01 — VAL-07: attempt execution key vs Provider-call identity

**Problem addressed:** R1's generic evidence field `idempotencyKey` could be read as a shared Provider-level key for all logical calls of an Attempt, while the accepted Batch B TaskAttempt has no requestId field.

**R2 disposition:**

- Defined six distinct layers in `02` §2.4: (1) Attempt execution idempotency key **`taskId:attemptNo`** (D-07 accepted, unchanged); (2) **`logicalCallId`** per logical Provider call; (3) Provider call-level idempotency key **not defined by D-07 → GAP-07-02** (no rule invented); (4) **`requestId`** per logical call; (5) same-call lookup/reconciliation/replay keeps original ids; (6) new Attempt/new logical call carries new ids at its layer.
- Multiple logical Provider calls per Attempt remain allowed. They share the attempt-level `attemptIdempotencyKey` only as an Attempt label; they **must not share an external Provider idempotency key**. D-07's `taskId:attemptNo` is never redefined or renamed as Provider dedupe. No production TaskAttempt field/interface added.
- Renamed evidence field to **`attemptIdempotencyKey`**. Provider-call-level key is not a required field; if a provider has one, it would require separate review. A requestId is not automatically a substitute for a separate provider-required idempotency key.
- Same logical call lookup/reconciliation/replay always uses its original `requestId` and preserves `logicalCallId`; new logical call= new logicalCallId/requestId; new Attempt= new attemptId/attemptNo/attempt-idempotency-key. No silent requestId regeneration.
- **V07-13 unified**: it now says only attempt key and per-call requestId are verifiable via test-only append-only **AttemptCallEvidence** linked by taskId/attemptId/logicalCallId. It no longer implies TaskAttempt has a requestId field. The original CANDIDATE-02 per-Attempt key/requestId verifiability requirement is retained and not lowered.
- Cases: **V07-37..43 added (7)**; **V07-13/30/31 adjusted**. Full mapping: `11-R1-R2-CASE-MAP.csv`.

**Status:** GAP-07-02 is an **OPEN design gap**. No claim that distinct Provider calls can share a key or are safely Provider-deduplicated. No new Human business policy requested; H-C01 unaffected/open.

## 3. R2-02 — VAL-10: execute state vs accepted result, valid linkage, deterministic BatchSummary

**Problem addressed:** R1 excluded a special “ACCEPTED Item state” but still spoke of accepted count from Item state; it did not define a mapping from Batch/Item to accepted Batch B ProductionTask/TaskAttempt/AcceptedTaskResult.

**R2 disposition in `05` §2.1–2.2 and all V10 rows:**

- **`Item.executionState`** is technical (from mapped TaskAttempt; candidate PENDING/RUNNING/SUCCEEDED/FAILED/CANCELED/UNKNOWN). **No ACCEPTED execution state.**
- **`Item.acceptance`** is separate and **derived**, not a state enum. It is ACCEPTED only if the mapped Task has `status==ACCEPTED` and `acceptedResultId` resolves to a valid D-09 `AcceptedTaskResult` for that item/task/attempt (output hash/QC matched; AcceptanceDecision ACCEPT where R2 audit model applies). SUCCEEDED alone never counts accepted.
- **`acceptedItemResultId` semantics**: pointer equal to `AcceptedTaskResult.resultId`; set once only via valid D-09 acceptance; equals mapped Task.acceptedResultId; at most one and immutable. Absence = unaccepted, not failure. It is not a summary or second accepted fact.
- **BatchSummary unique derivation**: computed by one deterministic function from Item `executionState` **and valid acceptance links**: acceptedCount only from validAccepted; failed/pending from execution state; duplicateCount/missingCount expected 0 for N=3; the N=3 B-fail scenario yields `partial_success` with accepted 2 / failed 1 / duplicate 0 / missing 0. Summary is never an independent truth; SUCCEEDED alone cannot increment accepted.
- **Explicit R2 test-only mapping candidate (still review-pending, GAP-10-01):** Batch 1:N Item; **Item 1:1 ProductionTask**; **ItemAttempt 1:1 TaskAttempt** (same attemptId/attemptNo); **acceptedItemResultId 0..1 → AcceptedTaskResult.resultId**; Batch grouping is test-only and no production Batch object/schema is claimed. A/B/C recovery maps only B's Task to a new TaskAttempt/new ItemAttempt; A/C tasks/attempts/accepted links unchanged. This is a test validation model, not approved architecture; if review cannot accept it without changing accepted model → GAP-10-01 OPEN and complete VAL-10 conclusion **BLOCKED**.
- **Updated** all V10-01..20 expected state/allowed/forbidden/evidence to use these semantics; **added V10-21..28 (8)** for SUCCEEDED≠accepted, invalid/dangling accepted links, pointer semantics, deterministic recompute, cardinality mapping, independent recovery, mapping scope, missing mapping block.
- Cases: V10-21..28 added; V10-01..20 adjusted; mapping ledger in `11-R1-R2-CASE-MAP.csv`; R2 changes total count in `06`.

**Status:** GAP-10-01 remains OPEN review (candidate mapping supplied). No accepted architecture/schema changed; no lowering D-10.

## 4. R2-03 — VAL-09: AcceptanceDecision operation idempotency contract

**Problem addressed:** R1 had an at-most-one/normal duplicate statement but no complete test-only idempotency key/fingerprint/replay-ordering contract.

**R2 disposition in `04` §3.2 and `06` V09-30..36:**

- **Unique key:** `decisionKey = taskId:attemptId` for the single terminal acceptance-decision operation per attempt. ACCEPT/REJECT **share that one namespace**; `decision` is in the request fingerprint. `decisionId` is generated record id (not the key). New attempt = new attemptId/new key. Same key across ACCEPT and REJECT conflicts, never two outcomes.
- **Request fingerprint:** version 1, `SHA-256(canonicalJSON({schemaVersion,taskId,attemptId,decision,decidedBy,decidedAt,reason,qcRef,qcHash,outputRef,outputHash}))`; canonical UTF-8/sorted keys/no insignificant whitespace/exact NFC reason. All decision/audit-input fields included; unknown fields rejected. Server outputs `decisionId`, `recordedAt`, `acceptedResultId`, `candidateRejectionId` are not fingerprint inputs. Changed/missing/ambiguous field does not reuse old decision.
- **Replay ordering:** after request-shape validation/compute, query existing decision by `decisionKey` **before** current revision/Task status/Attempt status/QC guard (mirrors accepted Batch B R3 principle that existing idempotency result precedes current business/revision guard; test-only contract, no Batch B API name copied/production model changed). Existing with same fingerprint → return original decision + accepted/rejection reference; no new record/state/side effect. Existing with different fingerprint → `IDEMPOTENCY_CONFLICT`; no write. No existing → apply H-B04/current-state/QC/hash guards then create one decision + linked result/rejection atomically with unique-key race recheck.
- AcceptanceDecision remains audit-only; ACCEPT links exactly one AcceptedTaskResult; REJECT links existing CandidateRejection; no second truth; H-B02 OPEN; no revocation/replacement/re-acceptance policy.
- **Added V09-30..36 (7)**: same-key/same-fingerprint replay; different-fingerprint conflict; pre-state-guard replay; shared ACCEPT/REJECT namespace; canonical field coverage; controlled concurrent same-key; missing/ambiguous key → GAP-09-02.
- **Adjusted V09-17** to include decisionKey/requestFingerprint in the ACCEPT record requirements. GAP-09-02 is OPEN design review; if key/fingerprint cannot be accepted, no idempotency PASS claim (BLOCKED); no vague fallback.

## 5. Case counts and change ledger

| VAL | R1 cases | R2 added | R2 adjusted | R2 total |
|---|---:|---:|---:|---:|
| VAL-07 | 36 | 7 (V07-37..43) | 3 (V07-13,30,31) | **43** |
| VAL-08 | 24 | 0 | 0 | **24** (R1 text retained verbatim) |
| VAL-09 | 29 | 7 (V09-30..36) | 1 (V09-17) | **36** |
| VAL-10 | 20 | 8 (V10-21..28) | 20 (V10-01..20) | **28** |
| **Total** | **109** | **22** | **24** | **131** |

- **All 109 R1 IDs retained; no deletion, no lowered criterion, no renumbering.** Map ledger `11-R1-R2-CASE-MAP.csv` contains all 131 rows: **85 RETAINED_VERBATIM, 24 RETAINED_ADJUSTED, 22 ADDED**, with source review item, original criterion anchor, R1/R2 line numbers, class/scenario and summary.
- R0's 66 and R1's 109 are all traceable through previous R1 map (`R0→R1` on R1 branch) and the R2 ledger.
- **All 131 cases NOT RUN.** No tests/harness/PoC created/run.

## 6. What remains OPEN / GAP / BLOCKED

- **H-B04 OPEN** (four questions; four-part authority); **H-C01 OPEN**; **H-C02 OPEN**; **H-B02 OPEN** (outside Batch C). **H-06 Batch C NOT GRANTED**; VAL-07..10 NOT RUN.
- **GAP-07-02 OPEN** — D-07 does not define Provider-call-level idempotency key; no invented rule. R2 does not grant Provider shared-key safety.
- **GAP-09-01** still design-review (AcceptanceDecision/reason), now extended with R2-03 idempotency contract; **GAP-09-02 OPEN** (decisionKey/fingerprint contract review; if unresolved no idempotency PASS).
- **GAP-10-01 OPEN** — R2 candidate Batch/Item mapping is review-pending; if rejected/unverifiable, VAL-10 complete conclusion BLOCKED.
- No accepted decisions changed: CANDIDATE-02 original criteria, VAL-06 accepted result, Batch B R3/validation/remediation/acceptance, H-B01/B03, H-B04/H-C01/H-C02/H-B02 states, H-06 NOT GRANTED all untouched. R0/R1 files untouched; main unchanged.

## 7. R2 deliverables and boundary

Revised `00`–`09`, this `10`, `11-R1-R2-CASE-MAP.csv`, and `12-PUBLICATION-MANIFEST.csv` (generated after upload). No production code/schema/DB/config/dependency/environment change; no real Provider/key/data; no Batch D/E/F/P0.5-05; no network/Tailscale/Funnel/Serve/NAS; no PR/merge/tag. This is a document candidate only; R2 is not accepted and grants no execution authorization.
