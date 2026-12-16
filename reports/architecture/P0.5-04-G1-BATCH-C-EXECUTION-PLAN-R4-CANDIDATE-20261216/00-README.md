# MAICUT P0.5-04 G1 — Batch C Execution Plan — R4 CANDIDATE (2026-12-16)

**STATUS: BATCH C EXECUTION PLAN R4 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

**Publication target:** independent GitHub review branch `review-p0.5-04-g1-batch-c-execution-plan-r4-candidate-20261216`, created from main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; main is not modified. **R0, R1, R2 and R3 preserved untouched**: R3 head `a6f01fd68ebec3ba0437635d313a80f6dae3e2a1`, R2 `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`, R1 `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`, R0 `1de0b01824f6adc03aa6f772da3a9202cf825349`. R4 is a new candidate, not an overwrite.

This package is a **candidate execution plan only** for Batch C: **G1-VAL-07, G1-VAL-08, G1-VAL-09, G1-VAL-10**. No validation, PoC, harness, code, database, dependency or configuration was created or executed for R4. It is not a validation report, not a Human decision, not an H-06 execution authorization and not a future implementation authorization.

## At a glance

| Item | Status |
|---|---|
| Batch C plan | **R4 CANDIDATE — awaiting ChatGPT independent review** |
| G1-VAL-07 | **NOT RUN** — R3/R2 content retained (43 cases) |
| G1-VAL-08 | **NOT RUN** — R1 text retained verbatim (24 cases); H-C02 OPEN |
| G1-VAL-09 | **NOT RUN** — R4-01 adds Decision ownership/cross-identity gate + existence-side-channel boundary (53 cases) |
| G1-VAL-10 | **NOT RUN** — R3/R2 content retained (28 cases) |
| Proposed case count | **148** (V07 43 + V08 24 + V09 53 + V10 28; R3 139 all retained + R4 9 added; all NOT RUN) |
| Batch C H-06 execution authorization | **NOT GRANTED** |
| H-B04 (ACCEPT/REJECT authority, four questions) | **OPEN** |
| H-C01 D-07 capability-combination clarification | **OPEN** |
| H-C02 D-08 fencing-token increment domain | **OPEN** |
| H-B02 business finality of AcceptedTaskResult | **OPEN — outside Batch C, not tested/decided** |
| GAP-07-02 / GAP-09-02 / GAP-10-01 | **OPEN / review (unchanged)** |
| GAP-09-03 / GAP-09-04 | **OPEN (unchanged)** |
| GAP-09-05 cross-identity decision-existence side-channel | **OPEN — residual risk, not claimed eliminated** |
| Production/implementation | none; no production code, DB, schema, config, dependency, Provider or data touched |

## R4 revision summary (only R4-01)

1. **Cross-identity existing-decision access:** after Authentication and decisionKey lookup, a new **Decision ownership** check compares the existing decision's stored original `decidedBy` with the authenticatedPrincipal. If different: return only a **generic rejection** — no AcceptanceDecision/AcceptedTaskResult/CandidateRejection content or references, **not IDEMPOTENCY_CONFLICT**, no write, no business-state change. If it is owned by the authenticated principal, R3 semantics remain: same fingerprint returns original; different fingerprint yields `IDEMPOTENCY_CONFLICT`. If no record exists, the R3 first-decision flow is unchanged (H-B04 action authorization, mutable guards, atomic write).
2. **Five checks are explicitly distinct:** Authentication → decision lookup → **Decision ownership** → **Idempotency** (owned fingerprint equality/conflict) → only when no record: **Authorization** (H-B04 allowlist) → **Mutable business guards** (Task/Attempt/revision/QC/hash) → atomic write. The previous R3 auth-first rule and idempotency-before-mutable-guards rule remain.
3. **Existence side-channel is NOT fully eliminated.** Even if other-owner denial has no content/ref and is not conflict, “no existing decision” after authentication still proceeds to the first-decision path and can behave differently (authorized creation may succeed). R4 does not claim indistinguishable responses or constant timing. This is recorded as **GAP-09-05 OPEN**; no new global read permission, H-B04 expansion, H-B02 change, or business policy is invented. Minimal follow-up: Human/ChatGPT decide whether residual risk is acceptable or authorize a separate uniformly non-disclosing visibility/response policy.
4. **R3/R2/R1 content retained:** R3 authentication-before-lookup, principal==decidedBy, decidedAt fixed/regeneration rules; R2-01 six identity layers/GAP-07-02; R2-02 executionState vs acceptance/BatchSummary/test-only mapping/GAP-10-01; R2-03 decisionKey/fingerprint/shared namespace; VAL-08 R1 text verbatim. H-B04/H-C01/H-C02/H-B02 OPEN; H-06 NOT GRANTED. **No accepted decision changed.**
5. **All 139 R3 cases retained**, add **V09-45..53 (9)**; no deletion or lowered criterion; all **148 cases NOT RUN**. R3→R4 report `10-R3-R4-REVISION-REPORT.md`; map `11-R3-R4-CASE-MAP.csv`.

## Baseline identities (preserved)

| Baseline | Identity | Branch/path |
|---|---|---|
| R3 candidate | head `a6f01fd68ebec3ba0437635d313a80f6dae3e2a1`; 139 cases | `review-p0.5-04-g1-batch-c-execution-plan-r3-candidate-20261216` |
| R2 candidate | head `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`; 131 cases | `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216` |
| R1 candidate | head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`; 109 cases | `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216` |
| R0 candidate | head `1de0b01824f6adc03aa6f772da3a9202cf825349` | `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216` |
| CANDIDATE-02 validation plan | `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`; commit `3436660878d2d83a51ffd4f782e59aab17172b6f` | accepted plan |
| CANDIDATE-02 Human Acceptance Record | `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293` | accepted |
| G1 HDR | `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4` | unchanged |
| decision register | `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` | unchanged |
| Batch B R3/validation/remediation | `d390d10effb2d920da16ea9ba4f3429fda037fad`, `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026`, `01ee4f236946d81d76e402fdeaed3d134a650413` | accepted 2026-12-16 |
| Batch B Human Acceptance | commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` | — |

## Files in this R4 candidate package

1. [01 — Execution Scope and Prerequisites](01-EXECUTION-SCOPE-AND-PREREQUISITES.md)
2. [02 — VAL-07 Outbox / Idempotency / requestId Plan (R3/R2 text retained)](02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md)
3. [03 — VAL-08 Lease / Fencing / Retry / Dead-Letter Plan (R1 text retained verbatim)](03-VAL-08-LEASE-FENCING-PLAN.md)
4. [04 — VAL-09 QC + Human Acceptance / Authority Plan (R4)](04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md)
5. [05 — VAL-10 Item-Granularity Recovery Plan (R3/R2 text retained)](05-VAL-10-ITEM-RECOVERY-PLAN.md)
6. [06 — Test Matrix and Acceptance Criteria (R4)](06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md) — **all 148 cases**
7. [07 — Human Decisions, Risks and Effort (R4)](07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md)
8. [08 — Restrictions and Execution Gates (R4)](08-RESTRICTIONS-AND-EXECUTION-GATES.md)
9. [09 — Revision and SHA-256 Integrity Report (R4)](09-REVISION-AND-INTEGRITY-REPORT.md)
10. [10 — R3→R4 Revision Report](10-R3-R4-REVISION-REPORT.md)
11. [11 — R3→R4 Case Map](11-R3-R4-CASE-MAP.csv)
12. [12 — Publication Manifest](12-PUBLICATION-MANIFEST.csv)

## Dependency gates (unchanged from CANDIDATE-02)

VAL-06 PASS (19/19)+Human accepted → VAL-07 and VAL-09; VAL-07→VAL-08; VAL-08+VAL-09→VAL-10. No dependency edge changed; any predecessor FAIL/BLOCKED makes successor **BLOCKED**. **H-06 Batch C NOT GRANTED; H-B04/H-C01/H-C02/H-B02 OPEN; GAP-07-02/GAP-09-02/GAP-09-03/GAP-09-04/GAP-09-05/GAP-10-01 OPEN/review; all 148 cases NOT RUN.** No accepted decision changed.

## Boundary reminders

No VAL test was run; no PoC/Store/Worker/Redis/fault harness; no production code/schema/DB/config/dependency/environment change; no real Provider/key/data; no Batch D/E/F or P0.5-05; no network/Tailscale/Funnel/Serve/NAS; no PR/merge/tag. Test classes S/T/R/P/F/C remain as labelled in `06`; no claim of real DB durability or true concurrency. This is a candidate document set only for ChatGPT review; it is not accepted and authorizes nothing.

Historical R2/R3 retained text may refer to its previous case-map/report filenames on those preserved branches; the current R4 ledger is `10-R3-R4-REVISION-REPORT.md` / `11-R3-R4-CASE-MAP.csv`.
