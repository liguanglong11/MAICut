# MAICUT P0.5-04 G1 — Batch B Execution Plan — R0 CANDIDATE (2026-12-16)

**STATUS: CANDIDATE FOR REVIEW — NOT APPROVED / NOT AUTHORIZED / NOT EXECUTED**

This package is a **preparation artifact only**. It contains design proposals, contract drafts, test scenarios and decision requests for Batch B (G1-VAL-05, G1-VAL-06, G1-VAL-14). It is **not** a validation report, **not** an implementation authorization, and **not** an H-06 Batch B execution authorization. No Batch B validation, schema/prototype, test, Provider call, data migration or production change was performed in preparing it.

| Item | Value |
|---|---|
| Prepared | 2026-12-16（Asia/Shanghai） |
| Prepared for | ChatGPT independent review, then Human decision |
| Accepted plan reference | `P0.5-04-G1-TECHNICAL-VALIDATION-PLAN-R0-REVISED-CANDIDATE-02.md`, SHA-256 `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a` |
| Formal decision reference | `P0.5-04-G1-HUMAN-DECISION-RECORD.md`, SHA-256 `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4`（D-05 / D-06 / D-14） |
| Decision register | `P0.5-04-decision-register.csv`, SHA-256 `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` |
| Repository state observed | local HEAD `be24efa5261b88ae700072608dd5da3eddfc460a`; `origin/main` `2d2502575979a1e5ce0c3fd2e82e99c7d5c151e3`（at preparation start） |
| Batch B scope | G1-VAL-05 / D-05；G1-VAL-06 / D-06；G1-VAL-14 / D-14 — **only** |
| Current Batch B validation status | **NOT RUN / NOT EXECUTED** |

## Files in this candidate package

1. **[`01-EXECUTION-PLAN.md`](01-EXECUTION-PLAN.md)** — the Batch B Execution Plan: scope, baseline, gates, sequencing, work breakdown, boundaries, downstream inputs.
2. **[`02-EXECUTION-CARDS-VAL-05-06-14.md`](02-EXECUTION-CARDS-VAL-05-06-14.md)** — detailed execution cards for VAL-05, VAL-06 and VAL-14.
3. **[`03-DOMAIN-MODEL-AND-RELATIONSHIPS.md`](03-DOMAIN-MODEL-AND-RELATIONSHIPS.md)** — candidate ProductionTask / TaskAttempt / AcceptedTaskResult definitions, field constraints, lifecycle, relationship diagram, idempotency and immutability.
4. **[`04-INTERFACE-CONTRACTS.md`](04-INTERFACE-CONTRACTS.md)** — key Task/Attempt/Accepted repository & queue boundary contracts, Provider capability interface draft, request/response/usage/requestId/timeout/retry/error rules and fake-provider guidance.
5. **[`05-TEST-SCENARIOS-AND-ACCEPTANCE-MATRIX.md`](05-TEST-SCENARIOS-AND-ACCEPTANCE-MATRIX.md)** — design/schema/prototype test IDs, negative cases, traceability to CANDIDATE-02 acceptance criteria.
6. **[`06-HUMAN-DECISIONS-RISKS-EFFORT.md`](06-HUMAN-DECISIONS-RISKS-EFFORT.md)** — Human Decision Required list (with recommendations, blockers and architecture impact), risk register, dependencies and effort estimates.
7. **[`07-CANDIDATE-02-CONSISTENCY-CHECK.md`](07-CANDIDATE-02-CONSISTENCY-CHECK.md)** — consistency verification against accepted CANDIDATE-02/HDR and the discovered gaps against the existing repository.

## How to review this candidate

- Start with `01`, then read the three cards in `02`.
- Check the field-level semantics and state machines in `03` against D-05 and D-06; do not treat any candidate field name as approved.
- Check `04` for leakage of vendor-specific types into the domain, and for whether every Provider failure/timeout/retry is classifiable.
- Check the tests in `05` trace to the CANDIDATE-02 pass/fail criteria; flag any unstated assumption.
- Decide the true Human choices in `06` **only after** this review. Ordinary field names, test IDs, choice of existing test runner or other implementation details are not presented as Human decisions.

## What this candidate does not do

- It does **not** execute VAL-05, VAL-06, VAL-14 or any other VAL.
- It does **not** write or modify production code, introduce schemas/migrations, create a real Provider adapter, call a real Provider, use real API keys/customer data/production DB/Redis, change any config or install dependencies.
- It does **not** modify the accepted CANDIDATE-02 plan, HDR, decision-register, Batch A/A-R reports or any historical validation conclusion.
- It does **not** authorize Batch C/D/E/F or P0.5-05; it does not repair the six DOC conflicts; it does not operate Tailscale/Funnel/Serve/NAS/network.

**Stop point:** after independent review of this candidate, ChatGPT reports findings; Human decides `06` and whether to grant H-06 Batch B execution authorization. Until then: no execution.
