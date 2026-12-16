# 08 — Batch C Restrictions and Execution Gates (R4 CANDIDATE)

**CANDIDATE ONLY — NOT APPROVED / NOT AUTHORIZED / NOT RUN.** This document records the gates and red lines for any future Batch C execution.

## 1. Authorization layers — keep separate

| Layer | What it allows | Current state |
|---|---|---|
| This R4 candidate plan | nothing but review; R0/R1/R2/R3 preserved | **not accepted** |
| CANDIDATE-02/HDR D-07..D-10 | baseline requirements/approved decisions, not execution | accepted historically |
| VAL-06 PASS + Human accepted (Batch B, 2026-12-16) | prerequisite satisfied for VAL-07 and VAL-09 entry | yes — 19/19 accepted |
| **H-B04** — who may ACCEPT / who may REJECT / same group / record-revoke (Human decision, four questions) | enables VAL-09 acceptance cases | **OPEN — unresolved** |
| **H-C01** — D-07 provider capability-combination/lookup-result clarification | fixes candidate rule for affected VAL-07 cases | **OPEN — clarification requested** |
| **H-C02** — D-08 fencing-token increment domain clarification | fixes candidate rule for cross-Attempt VAL-08 cases | **OPEN — clarification requested** |
| **H-B02** — business revocation/replacement/re-accept finality | outside Batch C, not tested | **OPEN** |
| **GAP-07-02** — Provider-call-level idempotency key undefined | R2-01 does not invent a Provider-call key | **OPEN design gap** |
| **GAP-09-02** — AcceptanceDecision idempotency key/fingerprint | R2-03 candidate contract | **OPEN design review** |
| **GAP-10-01** — Batch/Item test mapping | R2-02 candidate mapping review-pending | **OPEN design review** |
| **GAP-09-03** — decidedAt generation responsibility | R3-01 candidate caller-generated fixed field | **OPEN design review** |
| **GAP-09-04** — revocation vs read historical idempotent result | R3-01 does not decide; H-B04 unchanged | **OPEN** |
| **GAP-09-05** — cross-identity decision-existence side-channel | R4-01 records residual; no full-elimination claim | **OPEN** |
| **H-06 Batch C execution authorization** | authorizes only named VAL-07..10 work and test-only harness scope | **NOT GRANTED** |
| Test-only harness authorization | included in H-06 scope; original plan separately requires it | **NOT GRANTED** |
| Future production implementation authorization | any actual implementation/migration | **not requested; not granted** |

None of the lines implies the next. ChatGPT review/plan publication is not Human acceptance or H-06. Batch B acceptance is not Batch C authorization.

## 2. Gate table (must be enforced before each future execution)

| Work | Mandatory entry conditions | If not met |
|---|---|---|
| VAL-07 | accepted CANDIDATE-02/HDR D-07; VAL-06 PASS + Human accepted; H-06 Batch C + authorized test-only harness; no upstream FAIL/BLOCKED; **H-C01 for capability-affected cases** | BLOCKED (do not run); no PASS claim for dependent cases without H-C01 |
| VAL-08 | **VAL-07 PASS**, H-06 Batch C; its own test-only worker/fence harness allowed; **H-C02 for cross-Attempt token-domain cases** | BLOCKED until VAL-07 PASS; cross-Attempt cases conditional until H-C02 |
| VAL-09 | VAL-06 PASS + Human accepted; **H-B04 resolved all four questions**; H-06 Batch C + acceptance harness allowed; GAP-09-01/GAP-09-02/GAP-09-03 review resolved; GAP-09-04/GAP-09-05 not claimed | BLOCKED / NOT FULLY EXECUTABLE until all decisions/gap resolved |
| VAL-10 | **VAL-08 PASS and VAL-09 PASS**; H-06 Batch C; test-only batch runner allowed | BLOCKED until both predecessors PASS |
| Any successor | all applicable predecessors PASS and all gates satisfied | FAIL/BLOCKED predecessor ⇒ successor **BLOCKED**, never skipped, never PASS by assumption |

No waiver is assumed or requested by this plan. If a Human ever grants a waiver under CANDIDATE-02, it must be an explicit recorded decision with exact scope; absent that, blocking is mandatory. Partial evidence does not satisfy a missing predecessor.

## 3. Prohibited actions — current task and any future Batch C work

- **Now:** no VAL execution, no PoC/harness/store/worker/Redis/fault injection creation, no code, no schema/DB/migration/configuration/dependency/environment change, no real Provider/key/data, no Tailscale/Funnel/Serve/NAS/network, no PR/merge/tag, no main modifications.
- **Even after H-06 (test-only validation only):** no production code/schema/database/config/dependency/environment changes; no real Provider/key/customer assets/production data; no real production Redis; no real production worker kill; no cloud or network config; no Batch D–F or P0.5-05; no modification of HDR/decision-register/original Validation Plan/CANDIDATE-02/Batch B R3/Batch B archives/Human Acceptance histories.
- Before authorization, creating `research/g1-batch-c/` or any test harness is forbidden by this task; this package only contains plan documents.
- No new Human policy decision beyond the requested **H-B04** (four questions) and clarification requests **H-C01/H-C02**; these are not amendments to D-07/D-08. **H-B02 remains OPEN**; no revocation/replacement/re-accept business policy is tested or invented. Only record-level immutability is tested (V09-15).
- No use of shared tokens as human identity; no inferred admin/operator/project-owner acceptance authority.

## 4. Test isolation, environment, tools (planned; NOT executed)

- Future authorized harness would use a new isolated directory (proposed `research/g1-batch-c/`), synthetic fixtures, **fresh temp `MAICUT_DATA`**, optional temp file-backed reference store, fake clock, controlled scheduler/barrier, fake Provider/renderer. Never production `data/`, production Redis, real assets or credentials.
- Existing tool versions observed (no install): Node **v20.19.5**; Vitest 2.1.9; TypeScript 5.9.3; Zod 3.25.76; tsx 4.23.15; ioredis-mock 9.0.0; fast-check 3.23.2; ioredis 5.11.1; @types/node 22.20.7. No new dependency required. No AI SDK/LiteLLM/gateway, no Node change.
- Planned only (not executed): `NODE_ENV=test BATCHC_NETWORK_DISABLED=1 MAICUT_DATA=$(mktemp -d /tmp/maicut-batchc-XXXXXX) ./node_modules/.bin/vitest run --config research/g1-batch-c/vitest.config.ts`; `./node_modules/.bin/tsc --noEmit -p research/g1-batch-c/tsconfig.json`. These paths/commands are proposals for a later authorization, not files or actions of this task.
- Isolation guard rails: assert no real network/fetch (spy/no-network flag), no production path; no credential read/print; no actual server; no production data. A test that needs production or real Provider is invalid: STOP/BLOCKED.
- ioredis-mock may serve as a deterministic queue/stream stand-in only; it does not prove real Redis atomicity/durability. Node child_process may simulate stop/restart in test only; it does not prove DB durability.

## 5. Stop conditions / failure handling

Stop immediately and record (never convert to PASS) if any of:
- H-06 Batch C authorization is absent, scope is narrower than required, or any gate/predecessor is FAIL/BLOCKED; H-B04 unresolved for VAL-09; H-C01/H-C02 unresolved for their dependent cases (no PASS claim);
- baseline drift: any required accepted plan/HDR/history changed or hash mismatch; state/contract requirement contradiction cannot be resolved by review;
- required evidence is missing, cannot distinguish evidence class, or a test simulated only sequential/in-memory behavior but claims real concurrency/durability;
- any prohibited write, real Provider/key/network, production data, or production code/config/schema change occurs or is required;
- a capability-combination or lookup rule is invented without H-C01; a fencing-token domain is assumed without H-C02; a business finality conclusion is drawn from record immutability (H-B02 OPEN);
- R2-01 identity layers conflated (attempt key used as shared Provider call key; Provider-call key invented without review); R2-02 SUCCEEDED counted as accepted / summary a second truth source / Item=Task mapping assumed without review; R2-03 AcceptanceDecision key/fingerprint ambiguous without GAP-09-02;
- R3-01 authentication after lookup / decidedBy self-asserted / existing decisionKey bypasses auth; wrong principal can replay before state guards; decidedAt regenerated instead of fixed; revoked-read permission assumed resolved (GAP-09-04); R4 non-owner access returns conflict/content refs instead of generic deny; decision ownership conflated with authorization/idempotency; existence side-channel claimed eliminated (GAP-09-05);
- duplicate AcceptedTaskResult/accepted key, duplicate logical side effect, lost task, stale worker accepted write, invalid fence accepted, unbounded retry or lost dead-letter reason; or a VAL-09 acceptance without authorized human or without reason;
- a test passes only by skipping a required case, weakening a criterion, or using an unapproved placeholder role/object.

For any original VAL fail trigger: report **FAIL** for that VAL with evidence; dependent validations become **BLOCKED**. Any missing prerequisite/decision/environment: **BLOCKED**, not FAIL unless a tested criterion was actually violated. `NOT RUN` is not PASS. Per-case statuses and overall status must be counted.

## 6. Evidence handling and review mechanics

- Each case must record: ID, class, precondition, seed/fake clock, action/fault point, before/after snapshots with counts/bytes/SHA-256, logs, expected vs actual, status, date/environment/commands/commit; failures preserved, never overwritten.
- Per-VAL report + raw evidence directory + machine-readable result summary + integrity manifest/hashes; preserve all failed/blocked evidence; no overwrite of prior archives. Test-only source snapshot, environment, script versions and git baseline recorded.
- After an authorized execution: report and stop for ChatGPT independent review, then Human decision. H-B04/H-C01/H-C02/plan unresolved is not bypassed. No next batch automatic.

## 7. Current stop point

This R4 candidate is published for ChatGPT independent review. **VAL-07–10 = NOT RUN; H-B04/H-C01/H-C02 = OPEN; H-B02 = OPEN; GAP-07-02/GAP-09-02/GAP-09-03/GAP-09-04/GAP-09-05/GAP-10-01 = review-pending; Batch C H-06 = NOT GRANTED; no tests/PoC/fault injection were run.** Do not start anything.
