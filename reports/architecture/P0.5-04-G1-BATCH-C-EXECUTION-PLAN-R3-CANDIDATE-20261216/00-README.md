# MAICUT P0.5-04 G1 — Batch C Execution Plan — R3 CANDIDATE (2026-12-16)

**STATUS: BATCH C EXECUTION PLAN R3 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

**Publication target:** independent GitHub review branch `review-p0.5-04-g1-batch-c-execution-plan-r3-candidate-20261216`, created from main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; main is not modified. **R0, R1 and R2 preserved untouched**: R2 branch `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216` head `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`, R1 head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`, R0 head `1de0b01824f6adc03aa6f772da3a9202cf825349`. R3 is a new candidate, not an overwrite.

This package is a **candidate execution plan only** for Batch C: **G1-VAL-07, G1-VAL-08, G1-VAL-09, G1-VAL-10**. No validation, PoC, harness, code, database, dependency or configuration was created or executed for R3. It is not a validation report, not a Human decision, not an H-06 execution authorization and not a future implementation authorization.

## At a glance

| Item | Status |
|---|---|
| Batch C plan | **R3 CANDIDATE — awaiting ChatGPT independent review** |
| G1-VAL-07 | **NOT RUN** — R2-01 content retained |
| G1-VAL-08 | **NOT RUN** — R1 text retained verbatim; H-C02 OPEN |
| G1-VAL-09 | **NOT RUN** — R3-01 adds authentication-before-lookup + decidedAt replay boundary |
| G1-VAL-10 | **NOT RUN** — R2-02 content retained |
| Proposed case count | **139** (V07 43 + V08 24 + V09 44 + V10 28; R2 131 all retained + R3 8 added; all NOT RUN) |
| Batch C H-06 execution authorization | **NOT GRANTED** |
| H-B04 (ACCEPT/REJECT authority, four questions) | **OPEN** |
| H-C01 D-07 capability-combination clarification | **OPEN** |
| H-C02 D-08 fencing-token increment domain | **OPEN** |
| H-B02 business finality of AcceptedTaskResult | **OPEN — outside Batch C, not tested/decided** |
| GAP-07-02 Provider-call-level idempotency key undefined | **OPEN** |
| GAP-09-02 AcceptanceDecision key/fingerprint review | **OPEN review** |
| GAP-10-01 Batch/Item test mapping | **OPEN review** |
| Production/implementation | none; no production code, DB, schema, config, dependency, Provider or data touched |

## R3 revision summary (only R3-01)

1. **Authentication is mandatory before idempotency lookup.** A trusted test-model authentication fixture yields an `authenticatedPrincipal` (human ActorRef, stable id); request `decidedBy` is only a claim, not a credential, and must match the principal exactly. Unauthenticated, missing, forged or mismatched identity is rejected **before any AcceptanceDecision lookup/return**, cannot get any decision/ref, and cannot bypass via an existing decisionKey. No result/existence leakage/no write.
2. **Authorization only for first creation.** With no existing decision, H-B04's action-specific ACCEPT or REJECT allowlist is checked (not assumed same group, no role inheritance). An exact-fingerprint replay by the original authenticated caller is not a new ACCEPT/REJECT operation and does not re-run H-B04; another identity cannot read. Whether permission **revocation** affects reading an old idempotent result is ambiguous → **GAP-09-04 OPEN** (not decided; no widening/narrowing H-B04).
3. **Mutable business guards only with no existing decision.** Order is **A Authentication → idempotency lookup → C mutable guards**. Existing + same fingerprint = return original without re-running Task/Attempt state, revision or QC guard; existing + different fingerprint = IDEMPOTENCY_CONFLICT; no existing = perform B authorization, QC/current state/hash guards, atomic write with unique-key race recheck.
4. **`decidedAt` replay rule.** `decidedAt` is caller-generated for the first operation and fixed; after timeout/lost response, retry must reuse the entire original request including the original `decidedAt`. Regenerating `decidedAt` changes the fingerprint → `IDEMPOTENCY_CONFLICT`, no silent overwrite or normalization. `recordedAt` remains server record time and is not in fingerprint. Field set and time precision are unchanged from R2. Timestamp responsibility is a candidate test-only rule → **GAP-09-03 OPEN**.
5. **R2 content retained** (not re-opened by R3): R2-01 VAL-07 six identity layers + GAP-07-02; R2-02 VAL-10 executionState vs acceptance, acceptedItemResultId pointer, deterministic BatchSummary, test-only Batch/Item↔Task/Attempt/Accepted mapping, GAP-10-01 OPEN; R2-03 `decisionKey`/fingerprint/conflict/shared namespace and AcceptanceDecision relationship. VAL-08 R1 text retained verbatim. No accepted decision changed.
6. **All 131 R2 cases retained**, add **V09-37..44 (8)**; no deletion or lowered criterion; all **139 cases NOT RUN**. R2→R3 revision report `10-R2-R3-REVISION-REPORT.md`; map `11-R2-R3-CASE-MAP.csv`.

## Baseline read (immutable identities)

| Baseline | Identity / SHA-256 | Published at |
|---|---|---|
| R2 candidate (historical, preserved) | head `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`; 131 cases; files unchanged | branch `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216` |
| R1 candidate (historical, preserved) | head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`; 109 cases | branch `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216` |
| R0 candidate (historical, preserved) | head `1de0b01824f6adc03aa6f772da3a9202cf825349` | branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216` |
| `P0.5-04-G1-TECHNICAL-VALIDATION-PLAN-R0-REVISED-CANDIDATE-02.md` | `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`; commit `3436660878d2d83a51ffd4f782e59aab17172b6f` | accepted plan |
| CANDIDATE-02 Human Acceptance Record | `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293` | accepted plan record |
| G1 HDR | `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4` | unchanged |
| decision-register | `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` | unchanged |
| Batch B R3/validation/remediation | mains `d390d10effb2d920da16ea9ba4f3429fda037fad`, `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026`, `01ee4f236946d81d76e402fdeaed3d134a650413` | accepted 2026-12-16 |
| Batch B Human Acceptance Record | commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` | — |

The plan does not alter CANDIDATE-02, HDR, decision-register, Batch B R3/archives/acceptance, H-B01/B03, A-R, histories or R0/R1/R2. VAL-01/02 BLOCKED, VAL-03 FAIL, VAL-06 19/19 accepted unchanged; VAL-07–10 NOT RUN.

## Files in this R3 candidate package

1. [01 — Execution Scope and Prerequisites](01-EXECUTION-SCOPE-AND-PREREQUISITES.md)
2. [02 — VAL-07 Outbox / Idempotency / requestId Plan (R2 text retained)](02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md)
3. [03 — VAL-08 Lease / Fencing / Retry / Dead-Letter Plan (R1 text retained verbatim)](03-VAL-08-LEASE-FENCING-PLAN.md)
4. [04 — VAL-09 QC + Human Acceptance / Authority Plan (R3)](04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md)
5. [05 — VAL-10 Item-Granularity Recovery Plan (R2 text retained)](05-VAL-10-ITEM-RECOVERY-PLAN.md)
6. [06 — Test Matrix and Acceptance Criteria (R3)](06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md) — **all 139 cases**
7. [07 — Human Decisions, Risks and Effort (R3)](07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md)
8. [08 — Restrictions and Execution Gates (R3)](08-RESTRICTIONS-AND-EXECUTION-GATES.md)
9. [09 — Revision and SHA-256 Integrity Report (R3)](09-REVISION-AND-INTEGRITY-REPORT.md)
10. [10 — R2→R3 Revision Report](10-R2-R3-REVISION-REPORT.md)
11. [11 — R2→R3 Case Map](11-R2-R3-CASE-MAP.csv) — all 131 R2 cases + new R3 cases
12. [12 — Publication Manifest](12-PUBLICATION-MANIFEST.csv) — hashes/bytes/lines/commits/links (after upload)

> Historical R2 doc text retained here may cite the R1→R2 report/map by name (`10-R1-R2-REVISION-REPORT.md`, `11-R1-R2-CASE-MAP.csv`); those files remain on the preserved R2 branch and are not duplicated in this R3 package. The current R3 ledger is `10-R2-R3-REVISION-REPORT.md` / `11-R2-R3-CASE-MAP.csv`.

## Dependency gates (unchanged from CANDIDATE-02)

```text
VAL-06 PASS (19/19) + Human accepted (2026-12-16)
   ├──> VAL-07 ──> VAL-08 ────────────────────────────────────────┐
   └──> VAL-09 (also H-B04) ──────────────────────────────────────┴──> VAL-10
```

VAL-07 requires VAL-06 PASS/accepted + H-06; VAL-08 requires VAL-07 PASS; VAL-09 requires VAL-06+H-B04; VAL-10 requires VAL-08+VAL-09 PASS. No dependency edge changed; any predecessor FAIL/BLOCKED makes its successor **BLOCKED**, never skipped/PASS. **H-06 Batch C execution authorization NOT GRANTED; H-B04/H-C01/H-C02/H-B02 OPEN; GAP-07-02/GAP-09-02/GAP-10-01 OPEN review; no accepted decision changed; all 139 cases NOT RUN.**

## Boundary reminders

- No VAL test was run; no test-only PoC/Store/Worker/Redis/fault harness was created; no production code/schema/DB/config/dependency/environment change; no real Provider/API key/production data; no Batch D/E/F/P0.5-05; no network/Tailscale/Funnel/Serve/NAS; no PR/merge/tag.
- Test-level distinctions remain: S sequential, T atomicity, R controlled interleaving only (not real concurrency), P file reload simulation (not DB durability), F test fencing authority, C contract. `06` labels each case.
- This is a candidate document set for ChatGPT review; separate Human decisions (H-B04/H-C01/H-C02) and H-06 Batch C authorization (if any) remain required. No execution authorization exists.
