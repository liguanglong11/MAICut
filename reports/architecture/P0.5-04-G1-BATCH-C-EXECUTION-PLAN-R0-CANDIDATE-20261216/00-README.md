# MAICUT P0.5-04 G1 — Batch C Execution Plan — R0 CANDIDATE (2026-12-16)

**STATUS: BATCH C EXECUTION PLAN R0 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

**Publication target:** independent GitHub review branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216`, created from main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; main is not modified by this candidate.

This package is a **candidate execution plan only** for Batch C — state-reliability fault-injection validation: **G1-VAL-07, G1-VAL-08, G1-VAL-09, G1-VAL-10**. No validation, PoC, harness, code, database, dependency or configuration was created or executed in preparing it. It is **not** a validation report, **not** a Human decision, **not** an H-06 execution authorization and **not** a future implementation authorization.

## At a glance

| Item | Status |
|---|---|
| Batch C plan | **R0 CANDIDATE — awaiting ChatGPT independent review** |
| G1-VAL-07 | **NOT RUN** — D-07 outbox/idempotency/requestId reconciliation plan |
| G1-VAL-08 | **NOT RUN** — D-08 lease/fencing/retry/dead-letter plan |
| G1-VAL-09 | **NOT RUN** — D-09 QC+Human acceptance plan; **H-B04 unresolved** |
| G1-VAL-10 | **NOT RUN** — D-10 item-granularity recovery plan; depends on VAL-08+VAL-09 |
| Proposed case count | **66** (V07 18 + V08 18 + V09 16 + V10 14; all NOT RUN) |
| Batch C H-06 execution authorization | **NOT GRANTED** |
| H-B04 action owner/role decision | **OPEN — Human decision requested** |
| Production/implementation | none; no production code, DB, schema, config, dependency, Provider or data touched |

## Baseline read (immutable identities)

| Baseline | SHA-256 | Published at |
|---|---|---|
| `P0.5-04-G1-TECHNICAL-VALIDATION-PLAN-R0-REVISED-CANDIDATE-02.md` | `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a` | commit `3436660878d2d83a51ffd4f782e59aab17172b6f` |
| `P0.5-04-G1-R0-CANDIDATE-02-HUMAN-ACCEPTANCE-RECORD.md` | `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293` | accepted plan record |
| Batch B R3 final execution plan | `00-README.md` `1e2b8914…` (package 11 files) | main `d390d10effb2d920da16ea9ba4f3429fda037fad` |
| Batch B validation archive | `00-README.md` `c86673ab…` | main `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026` |
| Batch B review remediation | `01-REVIEW-REMEDIATION-REPORT.md` `55d51986…` | main `01ee4f236946d81d76e402fdeaed3d134a650413` |
| Batch B Human Acceptance Record | `HUMAN-ACCEPTANCE-RECORD-20261216.md` | commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` |
| G1 HDR | `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4` | unchanged accepted decisions D-05..D-20 |
| decision register | `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` | unchanged |

**The plan does not alter** CANDIDATE-02, HDR, decision-register, Batch B R3, Batch B archives, Batch B Human Acceptance Record, Batch A or A-R histories. Historical statuses remain: **VAL-01 BLOCKED, VAL-02 BLOCKED, VAL-03 FAIL**. The accepted VAL-06 pass is 19/19; Batch C's proposed VAL-07/09 share that accepted prerequisite, but this does not imply VAL-07–10 are run.

## Files in this candidate package

1. [01 — Execution Scope and Prerequisites](01-EXECUTION-SCOPE-AND-PREREQUISITES.md)
2. [02 — VAL-07 Outbox / Idempotency / requestId Plan](02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md)
3. [03 — VAL-08 Lease / Fencing / Retry / Dead-Letter Plan](03-VAL-08-LEASE-FENCING-PLAN.md)
4. [04 — VAL-09 QC + Human Acceptance / Authority Plan](04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md)
5. [05 — VAL-10 Item-Granularity Recovery Plan](05-VAL-10-ITEM-RECOVERY-PLAN.md)
6. [06 — Test Matrix and Acceptance Criteria](06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md) — all 66 cases, expected states/writes, forbidden writes, evidence
7. [07 — Human Decisions, Risks and Effort](07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md) — H-B04 request, distinctions, risk register
8. [08 — Restrictions and Execution Gates](08-RESTRICTIONS-AND-EXECUTION-GATES.md)
9. [09 — Revision and Integrity Report](09-REVISION-AND-INTEGRITY-REPORT.md)

## Gate picture (candidate; no execution)

```text
VAL-06 PASS (19/19) + Human accepted (2026-12-16)
   ├──> VAL-07 (needs H-06 Batch C authorization) ──> VAL-08 (needs VAL-07 PASS)
   └──> VAL-09 (needs H-06 + H-B04 decision) ─────────────┐
                                                            ├──> VAL-10 (needs VAL-08 PASS + VAL-09 PASS)
VAL-08 PASS ────────────────────────────────────────────────┘
```

- VAL-07 is the only D-07 outbox/idempotency/requestId validation planned here; VAL-08 requires VAL-07 PASS, VAL-09 requires VAL-06 and H-B04, VAL-10 requires both VAL-08 and VAL-09 PASS. A prerequisite FAIL/BLOCKED makes the successor **BLOCKED**, never skipped/PASS.
- **H-06 Batch C execution authorization is not granted.** This plan does not start anything. **H-B04 is not resolved** and is a real D-09 precondition; it is not decided by this candidate.
- **H-B02** (business revocation/replacement finality of AcceptedTaskResult) remains outside Batch B/C; not reopened here.

## Boundary reminders

- No VAL-07/08/09/10 test was run; no test-only PoC/Store/Worker/Redis/fault harness was created; no production code/schema/DB/config/dependency/environment change; no real Provider/API key/production data; no Batch D/E/F or P0.5-05; no Tailscale/Funnel/Serve/NAS/network change.
- **Test-level distinctions:** sequential state-machine correctness; transaction atomicity; controlled interleaving concurrency; persistence/crash recovery simulation; fencing/writer authority. The matrix in `06` labels every case; **no sequential simulation can prove real concurrency, and no in-memory/file-store simulation can prove database durability or real crash recovery.** See `06` §1.
- This is only a candidate document set for ChatGPT review. After review, a separate Human decision on H-B04 and a separate H-06 Batch C authorization (if any) are required before execution.
