# MAICUT P0.5-04 G1 — Batch C Execution Plan — R2 CANDIDATE (2026-12-16)

**STATUS: BATCH C EXECUTION PLAN R2 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

**Publication target:** independent GitHub review branch `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216`, created from main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; main is not modified. **R0 and R1 are preserved untouched**: R0 branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216` head `1de0b01824f6adc03aa6f772da3a9202cf825349`; R1 branch `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216` head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`. R2 is a new candidate, not an overwrite of R0/R1.

This package is a **candidate execution plan only** for Batch C: **G1-VAL-07, G1-VAL-08, G1-VAL-09, G1-VAL-10**. No validation, PoC, harness, code, database, dependency or configuration was created or executed for R2. It is **not** a validation report, **not** a Human decision, **not** an H-06 execution authorization and **not** a future implementation authorization.

## At a glance

| Item | Status |
|---|---|
| Batch C plan | **R2 CANDIDATE — awaiting ChatGPT independent review** |
| G1-VAL-07 | **NOT RUN** — R2-01 separates attempt idempotency key / logical call / requestId / Provider-call key (GAP-07-02) |
| G1-VAL-08 | **NOT RUN** — unchanged from R1 (retained text), H-C02 OPEN |
| G1-VAL-09 | **NOT RUN** — R2-03 adds AcceptanceDecision idempotency key/fingerprint/replay contract |
| G1-VAL-10 | **NOT RUN** — R2-02 separates execution state vs accepted result, maps Batch/Item to Task/Attempt/Accepted and derives BatchSummary |
| Proposed case count | **131** (V07 43 + V08 24 + V09 36 + V10 28; R1 109 all retained + R2 22 added; all NOT RUN) |
| Batch C H-06 execution authorization | **NOT GRANTED** |
| H-B04 (ACCEPT/REJECT authority, four questions) | **OPEN** |
| H-C01 D-07 capability-combination clarification | **OPEN** |
| H-C02 D-08 fencing-token increment domain | **OPEN** |
| H-B02 business finality of AcceptedTaskResult | **OPEN — outside Batch C, not tested/decided** |
| Production/implementation | none; no production code, DB, schema, config, dependency, Provider or data touched |

## R2 revision summary (R2-01..R2-03 only; R1 items remain recorded)

1. **R2-01 (VAL-07)** separates six identity layers: attempt execution key `taskId:attemptNo` (D-07 unchanged) vs `logicalCallId` vs Provider-call-level idempotency key (not defined by D-07 → **GAP-07-02**, no invented rule) vs `requestId`; same-call lookup/reconciliation/replay keeps original ids; new Attempt/new logical call gets new ids. Multiple logic calls per Attempt are allowed but may **not** share an external Provider idempotency key; V07-13 now says verification is through test-only append-only `AttemptCallEvidence`, not a TaskAttempt requestId field. Adds V07-37..43.
2. **R2-02 (VAL-10)** separates technical `Item.executionState` (from TaskAttempt; no accepted state) from `Item.acceptance` (valid D-09 `AcceptedTaskResult` link only). `acceptedItemResultId` = pointer to `AcceptedTaskResult.resultId` (0..1). `BatchSummary` is deterministic derived from execution state + valid accepted links, never from SUCCEEDED alone and never a second source of truth. Introduces explicit review-pending test-only mapping: Batch 1:N Item, Item 1:1 ProductionTask, ItemAttempt 1:1 TaskAttempt, accepted item 0..1 AcceptedTaskResult. GAP-10-01 remains OPEN if mapping not accepted; VAL-10 conclusion BLOCKED. Updates all V10-01..20 expected words; adds V10-21..28.
3. **R2-03 (VAL-09)** defines test-only AcceptanceDecision idempotency: `decisionKey=taskId:attemptId` (shared ACCEPT/REJECT namespace), versioned request fingerprint over canonical request fields, same-key/same-fingerprint replay returns original, same-key/different-fingerprint conflict; existing idempotent decision lookup precedes current revision/state guard; replay no new record/state/side effect. Audit-only/no second business truth; H-B02 unchanged. Adds V09-30..36 and GAP-09-02 review candidate.
4. **VAL-08**: **no R2 changes.** `03-VAL-08-LEASE-FENCING-PLAN.md` is retained verbatim from R1 (same SHA); H-C02 stays OPEN and cross-Attempt cases remain conditional.
5. **No accepted decision changed**: CANDIDATE-02 criteria, VAL-06 acceptance, Batch B R3/archives/acceptance, H-B01/B03, H-B04 OPEN, H-C01 OPEN, H-C02 OPEN, H-B02 OPEN, H-06 NOT GRANTED, all 109 R1 cases retained (none deleted/lowered), all cases NOT RUN. R0/R1 files untouched; main untouched.

## Baseline read (immutable identities)

| Baseline | SHA-256 | Published at |
|---|---|---|
| R0 candidate (historical, preserved) | head commit `1de0b01824f6adc03aa6f772da3a9202cf825349`; files unchanged | branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216` |
| R1 candidate (historical, preserved) | head commit `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`; files unchanged | branch `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216` |
| `P0.5-04-G1-TECHNICAL-VALIDATION-PLAN-R0-REVISED-CANDIDATE-02.md` | `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a` | commit `3436660878d2d83a51ffd4f782e59aab17172b6f` |
| CANDIDATE-02 Human Acceptance Record | `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293` | accepted plan record |
| G1 HDR | `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4` | unchanged accepted decisions |
| decision-register | `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` | unchanged |
| Batch B R3/validation/remediation | main `d390d10effb2d920da16ea9ba4f3429fda037fad`, `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026`, `01ee4f236946d81d76e402fdeaed3d134a650413` | accepted 2026-12-16 |
| Batch B Human Acceptance Record | commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` | — |

The plan does not alter CANDIDATE-02, HDR, decision-register, Batch B R3/archives/acceptance, H-B01/B03, A-R, histories or R0/R1. Historical statuses VAL-01/02 BLOCKED, VAL-03 FAIL unchanged; VAL-06 19/19 + Human accepted remains prerequisite; VAL-07–10 NOT RUN.

## Files in this R2 candidate package

1. [01 — Execution Scope and Prerequisites](01-EXECUTION-SCOPE-AND-PREREQUISITES.md)
2. [02 — VAL-07 Outbox / Idempotency / requestId Plan (R2)](02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md)
3. [03 — VAL-08 Lease / Fencing / Retry / Dead-Letter Plan (retained R1 verbatim)](03-VAL-08-LEASE-FENCING-PLAN.md) — no R2 change
4. [04 — VAL-09 QC + Human Acceptance / Authority Plan (R2)](04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md)
5. [05 — VAL-10 Item-Granularity Recovery Plan (R2)](05-VAL-10-ITEM-RECOVERY-PLAN.md)
6. [06 — Test Matrix and Acceptance Criteria (R2)](06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md) — **all 131 cases**
7. [07 — Human Decisions, Risks and Effort (R2)](07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md)
8. [08 — Restrictions and Execution Gates (R2)](08-RESTRICTIONS-AND-EXECUTION-GATES.md)
9. [09 — Revision and SHA-256 Integrity Report (R2)](09-REVISION-AND-INTEGRITY-REPORT.md)
10. [10 — R1→R2 Revision Report](10-R1-R2-REVISION-REPORT.md)
11. [11 — R1→R2 Case Map](11-R1-R2-CASE-MAP.csv) — all 109 R1 cases + new R2 cases
12. [12 — Publication Manifest](12-PUBLICATION-MANIFEST.csv) — hashes/bytes/lines/commits/links (after upload)

## Dependency gates (unchanged from CANDIDATE-02)

```text
VAL-06 PASS (19/19) + Human accepted (2026-12-16)
   ├──> VAL-07 (needs H-06 Batch C; H-C01 affects capability cases) ──> VAL-08 (needs VAL-07 PASS; H-C02 for cross-Attempt fencing)
   └──> VAL-09 (needs H-06 + H-B04 four-question decision) ───────────────────────────────┐
                                                                                         ├──> VAL-10 (needs VAL-08 PASS + VAL-09 PASS)
VAL-08 PASS ──────────────────────────────────────────────────────────────────────────────┘
```

- VAL-07 requires VAL-06 PASS/accepted and H-06 Batch C; VAL-08 requires VAL-07 PASS; VAL-09 requires VAL-06 and H-B04; VAL-10 requires VAL-08 + VAL-09 PASS. No dependency edge changed; any predecessor FAIL/BLOCKED makes the successor **BLOCKED**, never skipped/PASS.
- **H-06 Batch C execution authorization is NOT GRANTED.** **H-B04, H-C01, H-C02, H-B02 are OPEN**; none is decided by this candidate. GAP-07-02/GAP-09-02/GAP-10-01 remain review-pending.
- **H-B02 remains OPEN**: business revocation/replacement/re-acceptance finality is outside Batch C; only record-level immutability is tested (V09-15).

## Boundary reminders

- No VAL-07/08/09/10 test was run; no test-only PoC/Store/Worker/Redis/fault harness was created; no production code/schema/DB/config/dependency/environment change; no real Provider/API key/production data; no Batch D/E/F or P0.5-05; no network/Tailscale/Funnel/Serve/NAS change; no PR/merge/tag.
- Test-level distinctions: S sequential; T transaction atomicity; R controlled interleaving (not real concurrency); P persistence/crash simulation (not real DB durability); F fencing/writer authority; C contract. Matrix `06` labels every case; no simulation proves production durability/concurrency.
- This is only a candidate document set for ChatGPT review. After review, separate Human decisions (H-B04/H-C01/H-C02) and an H-06 Batch C authorization (if any) are required. No execution authorization exists.
