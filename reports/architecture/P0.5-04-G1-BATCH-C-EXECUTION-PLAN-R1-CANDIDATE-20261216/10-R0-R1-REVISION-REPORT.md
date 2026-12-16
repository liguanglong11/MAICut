# 10 — R0→R1 Revision Report — Batch C Execution Plan (2026-12-16)

**R1 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN. R0 is a preserved historical candidate.**

## 1. Revision basis and immutability

- **R0**: branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216`, head `1de0b01824f6adc03aa6f772da3a9202cf825349`, directory `reports/architecture/P0.5-04-G1-BATCH-C-EXECUTION-PLAN-R0-CANDIDATE-20261216/`. R0 is not modified by R1; no R0 file overwritten. R1 is in the new directory on the new independent R1 branch.
- **Baselines unchanged**: main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; CANDIDATE-02 hash `1f6fa3e2…b12a`; CANDIDATE-02 Human acceptance `15b51b67…4293`; HDR `0309e8db…fb4`; decision register `18afd103…acef`; Batch B R3/validation/remediation/acceptance histories. VAL-06 PASS + Human accepted remains; VAL-07–10 are NOT RUN.
- **R0→R1 review inputs**: R1-01..R1-07 review requirements; re-check of HDR D-07/D-08 and CANDIDATE-02 VAL-07..10 original text; Batch B R3 AcceptedTaskResult (`acceptedBy`, `acceptedAt`, `qc`, no `reason`) and CandidateRejection (`reason` **optional**, not guaranteed); accepted Batch B TaskAttempt (no requestId field); D-10 item model and accepted Batch B object model (no proof Item=ProductionTask).
- This document is the full revision record. The per-case change ledger is `11-R0-R1-CASE-MAP.csv`; the new full matrix is `06`; file identity/integrity is `09`.

## 2. Review findings → R1 dispositions

| Review item | Disposition in R1 | Location / cases | Still open? |
|---|---|---|---|
| **R1-01** VAL-07 Provider capability combination | Kept lookup and requestIdempotency as two independent boolean capabilities; added 2×2 matrix, per-combination query/retry/requestId/UNKNOWN/manual constraints; added all 5 lookup results; recorded D-07 text ambiguity as **H-C01**; proposed fail-closed behavior is marked candidate, not D-07 change | `02` §2.1–2.2; **V07-19..28** (10 new) | **H-C01 OPEN** |
| **R1-02** GAP-07-01 AttemptCallEvidence | Defined test-only append-only record: taskId, attemptId, logicalCallId, capability, requestId, idempotencyKey, callStatus/reconciliationResult, providerRef/resultEvidence, recordedAt/source; one Attempt may have multiple logical calls; per-call requestId unique; lookup original-id; no silent new id; query/verify/append rules | `02` §2.3; **V07-29..36** (8 new) | design review; no production schema |
| **R1-03** GAP-09-01 acceptance/rejection reason | Rechecked accepted fields: AcceptedTaskResult has no reason, CandidateRejection.reason optional. Proposed test-only append-only `AcceptanceDecision` covering ACCEPT and REJECT, required non-empty reason, ActorRef/UTC, task/attempt, QC ref, `outputRef`/hash, acceptedResultId or candidateRejectionId; 1:1 link to accepted result or existing rejection, no duplicate rejection/double truth; idempotent/append-only | `04` §3; **V09-17..24** (8 new) | **GAP-09-01 design review**; if unresolved BLOCKED |
| **R1-04** H-B04 authority split | H-B04 now asks separately: who ACCEPT, who REJECT, same group or not, how recorded/revoked. Separate named-Human allowlists recommended; never assumes same; no names/IDs fabricated; no owner/admin/developer/operator/agent/shared-token inference | `04` §2; `07` §2.1; **V09-25..29** (5 new) | **H-B04 OPEN** |
| **R1-05** H-B02 boundary | V09-15 revised to **record-level immutability only**: no in-place modify/overwrite/delete of AcceptedTaskResult. Removed any revocation/replacement/re-accept judgment; H-B02 remains OPEN and outside Batch C | `06` V09-15; `01`/`04`/`07`/`08` | **H-B02 OPEN** |
| **R1-06** VAL-08 token increment domain | D-08 does not uniquely state the domain. New **H-C02** asks per-Attempt/per-Task/per-resource/global, incl. whether new Attempt must have higher token and reject old token. Candidate per-Task never-reset sequence; added cross-Attempt old-worker/new-token scenario plus persistence/isolation/domain-declaration cases; controlled interleaving ≠ real concurrency retained | `03` §2.1; **V08-19..24** (6 new) | **H-C02 OPEN** |
| **R1-07** VAL-10 Item granularity | Withdrew implied “each Item = ProductionTask”. Explicit test-only Batch container + three independent Items A/B/C: Item state, ItemAttempt, output, ItemRecoveryRecord, derived partial_summary, dependency declarations; no production schema claim; any three-ProductionTask equivalence requires review | `05` §2.1; V10-01..14 vocabulary-aligned; **V10-15..20** (6 new) | **GAP-10-01 design-review candidate** |

No original VAL criterion was removed, shortened, or relaxed. New cases are additive test detail/necessary conditions; if a reviewer concludes a candidate cannot satisfy an original criterion without changing an accepted model/decision, record BLOCKED/escalate, do not lower the criterion.

## 3. Original acceptance criteria ↔ R1 coverage (full quotes remain verbatim in `02`–`05` §1)

| VAL | Original acceptance requirement anchor (unchanged) | R1 cases covering it | R1 additions |
|---|---|---|---|
| VAL-07 | outbox persisted/outbox no lost task; one attempt/no duplicate side effect; worker crash before writeback no duplicate accepted; timeout lookup first / no query → UNKNOWN/manual; per-attempt idempotency key+requestId verifiable; ≤1 accepted; all original fail triggers | V07-01..18 | capability matrix V07-19..28; AttemptCallEvidence V07-29..36 |
| VAL-08 | leaseOwner+leaseExpiresAt+monotonic fence; expired old-worker write 100% rejected/no state change; valid new owner only; two-worker one success; retry cap/backoff; dead-letter reason + manual retry; no duplicate accepted | V08-01..18 | cross-Attempt token domain/stale worker V08-19..24 |
| VAL-09 | no accepted without Human; exactly one accepted after explicit named Human acceptance with acceptedBy/acceptedAt/reason; QC alone/queue done not accepted; rejection; duplicate; audit who/when/why; original fail triggers; Human defines role | V09-01..16 (V09-15 narrowed to record immutability) | AcceptanceDecision/reason V09-17..24; action-specific authority V09-25..29 |
| VAL-10 | N=3 one failure only failed retried; accepted A/C calls/hashes unchanged; local persistence; partial_summary 2 accepted/1 failed/0 dup/0 missing; dependency/affected declared; dead-letter/manual recovery | V10-01..14 (Batch/Item vocabulary) | container/Item model/dependency/equivalence V10-15..20 |

Mapping covers all 109 R1 cases. Every original pass criterion still needs to be met plus the R1 additional necessary conditions.

## 4. R0→R1 case-change summary (full ledger in `11-R0-R1-CASE-MAP.csv`)

- **66 R0 case IDs all retained** (none deleted or renumbered): 54 retained verbatim; 12 text-adjusted.
- **12 adjusted R0 cases:** **V09-15** (H-B02 boundary narrowing from record immutability wording/removal of business revocation/replacement language) and **V10-01, V10-02, V10-04, V10-05, V10-07, V10-08, V10-09, V10-11, V10-12, V10-13, V10-14** (vocabulary aligned to Batch container/Items; original intents kept). V10-03, V10-06, V10-10 remain text-identical.
- **43 added cases:** V07-19..28 (R1-01 capability matrix), V07-29..36 (R1-02 evidence), V08-19..24 (R1-06 token domain), V09-17..24 (R1-03 AcceptanceDecision/reason), V09-25..29 (R1-04 H-B04 split), V10-15..20 (R1-07 batch container/Item model).
- **New totals:** VAL-07 36 (18+18), VAL-08 24 (18+6), VAL-09 29 (16+13), VAL-10 20 (14+6) = **109 all NOT RUN**.
- `11-R0-R1-CASE-MAP.csv` has all 109 rows, change type (RETAINED_VERBATIM / RETAINED_ADJUSTED / ADDED), source review item, original criterion anchor, R0/R1 06 line numbers, class, scenario and summary. R0 line numbers refer to R0 06; R1 line numbers refer to R1 06.

## 5. Documents changed (all within the new R1 directory; no baseline/R0 edit)

| File | R1 change |
|---|---|
| `00-README.md` | R1 status/branch, R0-preserved note, 109 cases, revision summary and new decisions |
| `01-EXECUTION-SCOPE-AND-PREREQUISITES.md` | R1 branch, H-C01/H-C02 conditions, four-question H-B04, H-B02 OPEN, R1 additions |
| `02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md` | R1-01 capability matrix/lookup outcomes/H-C01; R1-02 AttemptCallEvidence/GAP-07-01 |
| `03-VAL-08-LEASE-FENCING-PLAN.md` | R1-06 token-domain H-C02 + cross-Attempt cases |
| `04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md` | R1-03 AcceptanceDecision; R1-04 H-B04 split; H-B02 boundary |
| `05-VAL-10-ITEM-RECOVERY-PLAN.md` | R1-07 Batch container + 3 Items, no implicit ProductionTask; recovery/summary/dependency model |
| `06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md` | 66 retained +43 =109; V09-15 revised; V10 vocabulary; new case tables |
| `07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md` | H-B04 split; H-C01/H-C02; GAP review items; H-B02 OPEN; R1 risks/effort caution |
| `08-RESTRICTIONS-AND-EXECUTION-GATES.md` | H-C01/H-C02 conditions, four-part H-B04, H-B02 OPEN, stop rules |
| `09-REVISION-AND-INTEGRITY-REPORT.md` | R1 baseline/revision/completeness + SHA-256 identity table |
| `10-R0-R1-REVISION-REPORT.md` | this report (new) |
| `11-R0-R1-CASE-MAP.csv` | complete 109-row change ledger (new) |
| `12-PUBLICATION-MANIFEST.csv` | generated after upload, lists R1 docs+commits/links (new) |

## 6. Remaining open items (do not assume decided)

- **H-B04 OPEN** — who ACCEPT / who REJECT / same group? / how recorded and revoked? VAL-09 cannot fully execute; VAL-10 blocked.
- **H-C01 OPEN** — D-07 2×2 provider capability combinations and found-success/found-failure/in-progress/not-found/ambiguous semantics; candidate fail-closed; no D-07 decision changed.
- **H-C02 OPEN** — D-08 fencing-token increment domain; candidate per-Task; cross-Attempt cases conditional.
- **H-B02 OPEN** — business revocation/replacement/re-accept finality; not decided/tested; V09-15 record immutability only.
- **GAP-09-01** design review — AcceptanceDecision/reason candidate; unresolved ⇒ VAL-09 cannot claim PASS.
- **GAP-07-01** design review — AttemptCallEvidence candidate; unresolved ⇒ VAL-07 cannot claim PASS on requestId audit.
- **GAP-10-01** design review — Batch container/Item test model; alternate three-ProductionTask equivalence requires review.
- **H-06 Batch C execution authorization NOT GRANTED**; all 109 cases NOT RUN.

No validation/test/PoC/harness was run or created; no production code/Schema/DB/config/dependency/environment changed; no Batch D/E/F or P0.5-05 started; no main change, PR, merge or tag.
