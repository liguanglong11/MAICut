# 09 — Batch C R2 Candidate Revision and SHA-256 Integrity Report (2026-12-16)

**STATUS: R2 CANDIDATE PREPARED FOR CHATGPT REVIEW — NOT ACCEPTED / NOT AUTHORIZED / NOT RUN.**

This is the **R2 revision** of the Batch C execution plan, responding to R2-01..R2-03. **R0 and R1 are preserved historical candidates** on their own branches; R2 creates a new directory and does not modify/overwrite R0 or R1 files.

## 1. Baseline verification (accepted sources and R1 untouched)

- **main** at preparation: `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` (unchanged); **R2 review branch**: `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216` (from main base).
- **R1 preserved**: branch `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216`, head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`, 109 cases. **R0 preserved**: branch head `1de0b01824f6adc03aa6f772da3a9202cf825349`.
- CANDIDATE-02 SHA-256 `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`, commit `3436660878d2d83a51ffd4f782e59aab17172b6f`; CANDIDATE-02 Human Acceptance Record `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293`; HDR `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4`; decision register `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef`.
- Batch B main refs `d390d10effb2d920da16ea9ba4f3429fda037fad` (R3), `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026` (validation), `01ee4f236946d81d76e402fdeaed3d134a650413` (remediation); Human Acceptance commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; VAL-06 PASS 19/19 accepted (2026-12-16) remains prerequisite.
- Rechecked for R2: D-07 text (attempt idempotency key vs requestId/ambiguous provider capability wording); accepted Batch B TaskAttempt has no requestId field (D-07 defers); accepted TaskStatus/AttemptStatus and AcceptedTaskResult fields (`resultId`, `taskId`, `attemptId`, `acceptedResultId`); Batch B R3 idempotency ordering (existing result before current revision/state guard). No accepted decision changed: H-B04/H-C01/H-C02/H-B02 stay OPEN; H-06 NOT GRANTED.
- No baseline/HDR/decision-register/CANDIDATE-02/Batch B/all earlier histories or R0/R1 files modified; no main/PR/merge/tag change. `03-VAL-08-LEASE-FENCING-PLAN.md` is R1 text **verbatim** (SHA equal to R1; no R2 change).

## 2. R2 revision scope

- New R2 directory; revised 00–09; new `10-R1-R2-REVISION-REPORT.md`; new `11-R1-R2-CASE-MAP.csv`; `12-PUBLICATION-MANIFEST.csv` generated after upload. No earlier file overwritten.
- **R2-01 (VAL-07):** separated six layers (attempt key `taskId:attemptNo`, logicalCallId, Provider-call-level key undefined→GAP-07-02, requestId, same-call lookup/replay, new Attempt/new logical call); renamed evidence field to `attemptIdempotencyKey`; multiple logical calls allowed but cannot share external Provider key; V07-13 now requires evidence via test-only `AttemptCallEvidence` (no TaskAttempt requestId field); adds V07-37..43, adjusts V07-13/30/31.
- **R2-02 (VAL-10):** split technical `Item.executionState` vs D-09-derived `Item.acceptance`; `acceptedItemResultId` is only a pointer to `AcceptedTaskResult.resultId`; BatchSummary deterministic from executionState + valid acceptance links (never SUCCEEDED alone / never second truth); explicit review-pending test-only mapping (Batch 1:N Item; Item 1:1 ProductionTask; ItemAttempt 1:1 TaskAttempt; accepted 0..1); GAP-10-01 retains OPEN if mapping not accepted; rewrote V10-01..20, adds V10-21..28.
- **R2-03 (VAL-09):** test-only AcceptanceDecision idempotency contract: `decisionKey=taskId:attemptId` shared ACCEPT/REJECT namespace, `requestFingerprint` (SHA-256 canonical JSON fields), same-key/same-fingerprint returns original, different conflict; lookup before current state/revision guard; replay no record/state/side effect; no second truth; H-B02 unchanged; adds V09-30..36, adjusts V09-17; GAP-09-02 remains review-pending.
- **VAL-08:** no R2 change; retained verbatim from R1; H-C02 OPEN remains. 

## 3. Counts / required-content completeness

- **R2 total 131 cases:** VAL-07 43 (R0 18 + R1 18 + R2 7), VAL-08 24 (R1 24 unchanged), VAL-09 36 (16+13+7), VAL-10 28 (14+6+8). **All 109 R1 IDs retained**; 85 verbatim, 24 adjusted (V07-13/30/31, V09-17, V10-01..20), 22 added (V07-37..43, V09-30..36, V10-21..28). All **NOT RUN**.
- `11-R1-R2-CASE-MAP.csv` is the complete 131-row R1→R2 ledger with source review item, original criterion anchor, line numbers, classes, scenario and summary. `10-R1-R2-REVISION-REPORT.md` gives full dispositions.

| Requirement | Where covered |
|---|---|
| README / complete revised plan | `00`–`08`; 10; 06 |
| Revised VAL-07 plan | `02` §2.4 R2-01 plus V07-37..43 |
| Revised VAL-08 plan (unchanged) | `03` exact R1 text; README/10 say no R2 change |
| Revised VAL-09 plan | `04` §3.2 R2-03 plus V09-30..36 |
| Revised VAL-10 plan | `05` §2.1–2.2 R2-02 plus V10-01..28 |
| Complete test matrix | `06` 131 cases, all expected/forbidden/evidence |
| Human decisions / risks / effort | `07` (H-B04/H-C01/H-C02 OPEN, H-B02 OPEN, gaps) |
| Restrictions / gates | `08` (H-06 NOT GRANTED, no execution) |
| R1→R2 Revision Report | `10-R1-R2-REVISION-REPORT.md` |
| R1→R2 Case Map | `11-R1-R2-CASE-MAP.csv` |
| SHA-256 / integrity report | this `09` table + manifest |
| Publication manifest | `12-PUBLICATION-MANIFEST.csv` (after upload; 00–11 rows, not self-listed) |

## 4. Open items (none decided by this plan)

1. **H-B04 OPEN** — four questions: who ACCEPT, who REJECT, same group?, record/revoke; no names/roles inferred.
2. **H-C01 OPEN** — D-07 provider capability-combination/lookup-result clarification.
3. **H-C02 OPEN** — D-08 fencing token increment domain.
4. **H-B02 OPEN** — business revocation/replacement/re-accept finality, outside Batch C; only record-level immutability tested.
5. **GAP-07-02 OPEN** — Provider-call-level idempotency key undefined by D-07; no invented rule/no shared-key claim. **GAP-07-01** design response is AttemptCallEvidence; still review.
6. **GAP-09-01** design response AcceptanceDecision/reason; **GAP-09-02 OPEN** — R2 decisionKey/requestFingerprint idempotency contract review; unresolved → no idempotency PASS.
7. **GAP-10-01 OPEN** — R2 test-only Item↔Task/Attempt/Accepted mapping review-pending; rejected/unverifiable → VAL-10 complete conclusion BLOCKED.
8. **H-06 Batch C execution authorization NOT GRANTED**; all 131 cases NOT RUN; no test/PoC/harness created; no production code/schema/DB/config/dependency/environment; no Batch D/E/F/P0.5-05.

## 5. File identity at this R2 candidate (pre-manifest)

These SHA-256 values are over the final R2 content before publication. `09` cannot self-hash; `12-PUBLICATION-MANIFEST.csv` will list 00–11 plus immutable commits and URLs (not itself). 09 table lists 00–08,10,11.

| File | Lines | Bytes | SHA-256 |
|---|---:|---:|---|
| `00-README.md` | 82 | 9,598 | `45635f907687f50fd5ea3b584b7a8014c5f170afd34f7b8dd98e65bfaa7e889f` |
| `01-EXECUTION-SCOPE-AND-PREREQUISITES.md` | 111 | 13,858 | `c10d19dfdf41c191e6381ee5086f89b5fec53261d015438df2eb76d6cde02e48` |
| `02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md` | 136 | 19,934 | `dfea54400a9eacefac5c1697c9db20ad83016bac7fce238387e572ce87bf7024` |
| `03-VAL-08-LEASE-FENCING-PLAN.md` | 68 | 9,435 | `349fda6ea86d2365701b777fab291aca0c33aab90e69bd85b7219ee74369ed5c` |
| `04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md` | 111 | 15,742 | `4a4e6ae62db00e7794523e1ee1da0a3e92cf8811cec11d26764014244d5881fa` |
| `05-VAL-10-ITEM-RECOVERY-PLAN.md` | 86 | 13,051 | `45a72b10fa2cd2caf679c054c2179f751db22610de41045dd02541bf5b8f62ee` |
| `06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md` | 226 | 45,285 | `83a6f77633ef1151b82ddde4e8c94f87211234d7ba7be19169f81446e8ee6a0c` |
| `07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md` | 84 | 12,488 | `ffe769999fd951fcb2d999494206434c1bc4271ce08dd9f375d48e5c2ab07886` |
| `08-RESTRICTIONS-AND-EXECUTION-GATES.md` | 75 | 9,322 | `36c8b7e5fb9fa16b9978a67c3571f75fec35c30529bb0850ba3387ff36128c86` |
| `09-REVISION-AND-INTEGRITY-REPORT.md` | (this file) | (self) | (not self-referential; see manifest) |
| `10-R1-R2-REVISION-REPORT.md` | 79 | 11,126 | `53b4e5f97d0f600006f4dac2378c93448a25909693179ea42488783193cdde67` |
| `11-R1-R2-CASE-MAP.csv` | 132 | 28,562 | `a16244dac305164851196431860dd30ff90cae73311a0d3c509d11615c9ddd51` |

## 6. Status

**Batch C Execution Plan R2 CANDIDATE — not accepted, not a validation result. VAL-07–10 all NOT RUN. H-B04/H-C01/H-C02/H-B02 OPEN; GAP-07-02/GAP-09-02/GAP-10-01 review-pending. H-06 NOT GRANTED. No tests/PoC/fault injection; no production code/schema/DB/config/dependency/environment change; no Batch D/E/F/P0.5-05.**
Await ChatGPT independent re-review; then Human decisions may follow. This candidate authorizes nothing.
