# MAICUT P0.5-04 G1 — Batch C Execution Plan — R1 CANDIDATE (2026-12-16)

**STATUS: BATCH C EXECUTION PLAN R1 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

**Publication target:** independent GitHub review branch `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216`, created from main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; main is not modified by this candidate. **R0 is preserved untouched** on branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216` (head `1de0b01824f6adc03aa6f772da3a9202cf825349`) in its own R0 directory. R1 is a revision of that historical candidate, not an overwrite.

This package is a **candidate execution plan only** for Batch C: **G1-VAL-07, G1-VAL-08, G1-VAL-09, G1-VAL-10**. No validation, PoC, harness, code, database, dependency or configuration was created or executed in preparing it. It is **not** a validation report, **not** a Human decision, **not** an H-06 execution authorization and **not** a future implementation authorization.

## At a glance

| Item | Status |
|---|---|
| Batch C plan | **R1 CANDIDATE — awaiting ChatGPT independent review** |
| G1-VAL-07 | **NOT RUN** — R1 adds provider capability-combination matrix + AttemptCallEvidence |
| G1-VAL-08 | **NOT RUN** — R1 adds fencing-token increment domain/H-C02 + cross-Attempt cases |
| G1-VAL-09 | **NOT RUN** — H-B04 OPEN; R1 splits ACCEPT/REJECT authority + AcceptanceDecision |
| G1-VAL-10 | **NOT RUN** — R1 uses Batch container + 3 independent Items, not assumed ProductionTasks |
| Proposed case count | **109** (V07 36 + V08 24 + V09 29 + V10 20; R0 66 retained + R1 43 added; all NOT RUN) |
| Batch C H-06 execution authorization | **NOT GRANTED** |
| H-B04 action owner/role decision | **OPEN — four-part Human decision requested** |
| H-C01 D-07 capability combination clarification | **OPEN — Human clarification requested** |
| H-C02 D-08 fencing-token increment domain | **OPEN — Human clarification requested** |
| H-B02 business finality of AcceptedTaskResult | **OPEN — outside Batch C, not tested/decided** |
| Production/implementation | none; no production code, DB, schema, config, dependency, Provider or data touched |

## R1 revision summary (R1-01..R1-07)

1. **R1-01** VAL-07 now separates `lookupSupported` from `requestIdempotent`, covers all 2×2 combinations and lookup found-success/found-failure/in-progress/not-found/ambiguous; unresolved D-07 ambiguity recorded as **H-C01**, fail-closed candidate only (not a D-07 change).
2. **R1-02** GAP-07-01 response: test-only append-only `AttemptCallEvidence` with required fields, multiple logical calls per Attempt, per-call requestId uniqueness, original-id lookup, no silent new requestId, query/completeness rules; no production TaskAttempt field added.
3. **R1-03** GAP-09-01 response: test-only append-only `AcceptanceDecision` covers ACCEPT/REJECT, requires non-empty reason, links 1:1 to AcceptedTaskResult **or** existing CandidateRejection (optional rejection reason not assumed mandatory), prevents duplicate rejection/double truth.
4. **R1-04** H-B04 asks separately: who ACCEPT, who REJECT, whether same named group, how recorded/revoked; separate named-Human allowlists recommended, not presumed identical; no role/token inference.
5. **R1-05** V09-15 tests **record-level immutability only**; does not test or decide business revocation/replacement/re-acceptance. **H-B02 remains OPEN.**
6. **R1-06** fencing-token increment domain is not specified by D-08 → **H-C02** clarification; adds cross-Attempt retry scenario (old Worker old token rejected after new Attempt gets higher token; Task result not overwritten).
7. **R1-07** VAL-10 now explicitly uses a **Batch container + three independent Items** model; does not assume each Item is a ProductionTask. Any three-ProductionTask alternative requires a documented equivalence/review.

## Baseline read (immutable identities)

| Baseline | SHA-256 | Published at |
|---|---|---|
| R0 candidate (historical, preserved) | R0 package head commit `1de0b01824f6adc03aa6f772da3a9202cf825349`; R0 files unchanged | branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216` |
| `P0.5-04-G1-TECHNICAL-VALIDATION-PLAN-R0-REVISED-CANDIDATE-02.md` | `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a` | commit `3436660878d2d83a51ffd4f782e59aab17172b6f` |
| CANDIDATE-02 Human Acceptance Record | `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293` | accepted plan record |
| Batch B R3 final execution plan | main `d390d10effb2d920da16ea9ba4f3429fda037fad` | accepted 2026-12-16 |
| Batch B validation archive | main `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026` | — |
| Batch B review remediation | main `01ee4f236946d81d76e402fdeaed3d134a650413` | — |
| Batch B Human Acceptance Record | commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` | 2026-12-16 |
| G1 HDR | `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4` | unchanged decisions D-05..D-20 |
| decision register | `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` | unchanged |

**The plan does not alter** CANDIDATE-02, HDR, decision-register, Batch B R3/archives, Batch B Human Acceptance Record, Batch A/A-R histories, VAL-06 acceptance or any R0 file. Historical statuses remain **VAL-01 BLOCKED, VAL-02 BLOCKED, VAL-03 FAIL**. VAL-06 PASS (19/19) + Human accepted is the accepted prerequisite for VAL-07/VAL-09; VAL-07–10 remain NOT RUN.

## Files in this R1 candidate package

1. [01 — Execution Scope and Prerequisites](01-EXECUTION-SCOPE-AND-PREREQUISITES.md)
2. [02 — VAL-07 Outbox / Idempotency / requestId Plan (R1)](02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md)
3. [03 — VAL-08 Lease / Fencing / Retry / Dead-Letter Plan (R1)](03-VAL-08-LEASE-FENCING-PLAN.md)
4. [04 — VAL-09 QC + Human Acceptance / Authority Plan (R1)](04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md)
5. [05 — VAL-10 Item-Granularity Recovery Plan (R1)](05-VAL-10-ITEM-RECOVERY-PLAN.md)
6. [06 — Test Matrix and Acceptance Criteria (R1)](06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md) — **all 109 cases**, expected states/writes, forbidden writes, evidence
7. [07 — Human Decisions, Risks and Effort (R1)](07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md)
8. [08 — Restrictions and Execution Gates (R1)](08-RESTRICTIONS-AND-EXECUTION-GATES.md)
9. [09 — Revision and SHA-256 Integrity Report (R1)](09-REVISION-AND-INTEGRITY-REPORT.md)
10. [10 — R0→R1 Revision Report](10-R0-R1-REVISION-REPORT.md) — full change rationale/decision table
11. [11 — R0→R1 Case Change Map](11-R0-R1-CASE-MAP.csv) — every R0 case + new R1 cases
12. [12 — Publication Manifest](12-PUBLICATION-MANIFEST.csv) — file hashes/bytes/lines/commits/links (published after 00–11)

## Gate picture (candidate; no execution)

```text
VAL-06 PASS (19/19) + Human accepted (2026-12-16)
   ├──> VAL-07 (needs H-06 Batch C authorization; H-C01 affects capability cases) ──> VAL-08 (need VAL-07 PASS; H-C02 for cross-Attempt fencing)
   └──> VAL-09 (needs H-06 + H-B04 decision) ───────────────────────────────────────────────┐
                                                                                          ├──> VAL-10 (needs VAL-08 PASS + VAL-09 PASS)
VAL-08 PASS ───────────────────────────────────────────────────────────────────────────────┘
```

- VAL-07 requires VAL-06 PASS/accepted and H-06 Batch C; VAL-08 requires VAL-07 PASS; VAL-09 requires VAL-06 and H-B04; VAL-10 requires VAL-08 + VAL-09 PASS. **These dependency relations are unchanged from CANDIDATE-02.** A prerequisite FAIL/BLOCKED makes the successor **BLOCKED**, never skipped/PASS.
- **H-06 Batch C execution authorization is not granted.** **H-B04, H-C01 and H-C02 are open**; they are not decided by this candidate. Violating missing clarification cannot be used to claim PASS.
- **H-B02 remains OPEN**: business revocation/replacement/re-acceptance finality is outside Batch C; only record-level immutability is tested (V09-15).

## Boundary reminders

- No VAL-07/08/09/10 test was run; no test-only PoC/Store/Worker/Redis/fault harness was created; no production code/schema/DB/config/dependency/environment change; no real Provider/API key/production data; no Batch D/E/F or P0.5-05; no network/Tailscale/Funnel/Serve/NAS change; no PR/merge/tag.
- **Test-level distinctions:** S sequential; T transaction atomicity; R controlled interleaving (not real concurrency); P persistence/crash simulation (not real DB durability); F fencing/writer authority; C contract. Matrix `06` labels every case; no simulation proves production durability/concurrency.
- This is only a candidate document set for ChatGPT review. After review, separate Human decisions (H-B04/H-C01/H-C02) and an H-06 Batch C authorization (if any) are required. No execution authorization exists.
