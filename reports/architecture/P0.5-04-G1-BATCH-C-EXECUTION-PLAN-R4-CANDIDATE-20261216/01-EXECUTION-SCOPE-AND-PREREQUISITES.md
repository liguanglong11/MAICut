# 01 — Batch C Execution Scope and Prerequisites (R4 CANDIDATE)

**CANDIDATE ONLY — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

**Publication target:** independent GitHub review branch `review-p0.5-04-g1-batch-c-execution-plan-r4-candidate-20261216`, created from main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; main is not modified by this candidate. **R0, R1, R2 and R3 are preserved untouched**: R0 head `1de0b01824f6adc03aa6f772da3a9202cf825349`; R1 head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`; R2 head `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`; R3 head `a6f01fd68ebec3ba0437635d313a80f6dae3e2a1`.

## 1. Mandate and objective

Prepare a reviewable execution plan for Batch C — state-reliability fault injection — only:
**G1-VAL-07 (D-07), G1-VAL-08 (D-08), G1-VAL-09 (D-09), G1-VAL-10 (D-10)**. Objective: after future explicit authorization, produce isolated test-only evidence that MAICUT's business state, outbox, lease/fencing, acceptance and item-recovery boundaries behave according to the accepted CANDIDATE-02 requirements. This package does none of that execution; every case is **NOT RUN**.

## 2. Authoritative baseline actually read (not summary-only)

| Baseline | Identity used here |
|---|---|
| R0 candidate execution plan (historical) | R0 branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216`, head `1de0b01824f6adc03aa6f772da3a9202cf825349`; preserved, not modified by R1/R2/R3/R4 |
| R1 candidate execution plan (historical) | R1 branch `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216`, head `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`; 109 cases; preserved, not modified by R2/R3/R4 |
| R2 candidate execution plan (historical) | R2 branch `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216`, head `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`; 131 cases; preserved, not modified by R3/R4 |
| R3 candidate execution plan (historical) | R3 branch `review-p0.5-04-g1-batch-c-execution-plan-r3-candidate-20261216`, head `a6f01fd68ebec3ba0437635d313a80f6dae3e2a1`; 139 cases; preserved, not modified by R4 |
| R0 CANDIDATE-02 validation plan | `P0.5-04-G1-TECHNICAL-VALIDATION-PLAN-R0-REVISED-CANDIDATE-02.md`; SHA-256 `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`; immutable commit `3436660878d2d83a51ffd4f782e59aab17172b6f`; 903 lines / 122,781 bytes |
| CANDIDATE-02 Human Acceptance Record | `P0.5-04-G1-R0-CANDIDATE-02-HUMAN-ACCEPTANCE-RECORD.md`; SHA-256 `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293`; accepted 2026-12-15 (Asia/Shanghai) |
| G1 HDR | `P0.5-04-G1-HUMAN-DECISION-RECORD.md`; SHA-256 `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4`; D-07..D-10 approved |
| decision register | `P0.5-04-decision-register.csv`; SHA-256 `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` |
| Batch B final execution plan | Batch B R3 package, 11 files, main `d390d10effb2d920da16ea9ba4f3429fda037fad`; accepted 2026-12-16 |
| Batch B validation archive | Batch B validation package, main `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026`; VAL-05 36/36, VAL-06 19/19, VAL-14 16/16 |
| Batch B Review Remediation | Batch B review remediation package, main `01ee4f236946d81d76e402fdeaed3d134a650413`; atomicity fix included in acceptance basis |
| Batch B Human Acceptance Record | commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; accepted 2026-12-16 (Asia/Shanghai) |
| A-R and earlier histories | A-R report complete with VAL-01/02 BLOCKED; Batch A historical results unchanged (VAL-01 FAIL, VAL-02 BLOCKED, VAL-03 FAIL, VAL-04 PASS) |

The relevant original requirement text was read directly: CANDIDATE-02 §3 dependency graph/§4 batch route, and §5 detailed cards for G1-VAL-07 (lines ~397–416), G1-VAL-08 (~418–437), G1-VAL-09 (~439–458), G1-VAL-10 (~460–479). This package restates the requirements without deleting or weakening them; the original text remains authoritative if wording differs. No source requirement is replaced by this plan. R1, R2, R3 and R4 add reviewed test-detail/revision material (R1-01..R1-07, R2-01..R2-03, R3-01, R4-01); CANDIDATE-02 acceptance criteria, dependency graph and all original 66 cases remain retained.

## 3. Four validations and their required outcomes

| VAL | D | Type | Original required outcome (summary; details in card) | Does original require Human acceptance of result? | Extra authorization |
|---|---|---|---|---|---:|
| VAL-07 | D-07 | POC + TEST | Outbox persisted between business write and enqueue; unique taskId:attemptNo idempotency; requestId timeout reconciliation; unknown→manual; no lost task; ≤1 accepted | No — technical result review | Yes — test-only prototype/fault harness |
| VAL-08 | D-08 | POC + TEST | leaseOwner + leaseExpiresAt + monotonic fencingToken; stale/expired worker writes 100% rejected; two-worker race only one owner; retry cap/backoff/dead-letter; takeover no duplicate accept | No — technical result review | Yes — test-only worker/fence prototype |
| VAL-09 | D-09 | TEST + HUMAN | QC gives qcStatus only; no AcceptedTaskResult without explicit Human/business acceptance; explicit accepted action creates exactly one with acceptedBy/At/reason; reject/duplicate/unauthorized cases; audit who/when/why | **Yes — Human defines valid acceptance roles/process and signs off** | Yes — test-only acceptance path/API stub |
| VAL-10 | D-10 | POC + TEST | N=3 items, one fails → only failed item retried; accepted A/C hash/result unchanged; partial_summary correct; restart retains local success; affected dependencies explicit | No — result review; granularity/dependency rule change requires Human reopen | Yes — test-only batch runner/fake renderer |

The exact original methods, pass criteria and failure triggers are quoted in `02`–`05`. The CANDIDATE-02 acceptance/changes (both conditions, task states, H-B01/B03/B04 context) remain as recorded; this candidate does not re-open them.

## 4. Dependency and gate graph (mandatory)

```text
VAL-06 PASS (19/19, Human accepted 2026-12-16)
   │
   ├──> VAL-07 PASS ──> VAL-08 PASS ─────────────┐
   │                                              ├──> VAL-10 PASS
   └──> VAL-09 PASS (also needs H-B04) ──────────┘
```

| Validation | Must have before execution | Must have before PASS | Successor blocked if not PASS |
|---|---|---|---|
| VAL-07 | Accepted CANDIDATE-02/HDR D-07; **VAL-06 PASS + Human accepted**; H-06 Batch C authorization including test-only harness; **H-C01** for affected capability-combination cases | valid fault-injection evidence; all original VAL-07 pass criteria; no fail trigger; H-C01-dependent expected rule resolved | VAL-08 |
| VAL-08 | **VAL-07 PASS**; H-06 Batch C; its own test-only worker/fence harness; **H-C02** for cross-Attempt token domain | all VAL-08 pass criteria; no fail trigger; H-C02-dependent cross-Attempt cases resolved | VAL-10 (together with 09) |
| VAL-09 | **VAL-06 PASS + Human accepted**; **H-B04 Human decision (all four questions: ACCEPT/REJECT/same group/record-revoke)**; H-06 Batch C | all VAL-09 pass criteria + Human sign-off of role/process and results | VAL-10 |
| VAL-10 | **VAL-08 PASS and VAL-09 PASS**; H-06 Batch C | all VAL-10 pass criteria; no fail trigger | — (Batch C only; no Batch D–F authority) |

**Rule:** a prerequisite that is FAIL or BLOCKED makes every dependent validation **BLOCKED**; no dependency may be skipped or inferred from partial evidence. This plan does not assume any waiver. CANDIDATE-02 allows a Human waiver only as an explicit decision; none is granted and none is requested. The plan retains CANDIDATE-02's VAL-06 → VAL-07 → VAL-08, VAL-06 → VAL-09, VAL-08 + VAL-09 → VAL-10 relations exactly. R1/R2/R3/R4 add **no new dependency edges**: H-C01/H-C02 are clarification conditions affecting only the corresponding expected rules/cases, not replacements for any predecessor. R2/R3/R4 add no new gate; they refine identity, acceptance/summary, idempotency, authentication and decision ownership in the same four VALs.

## 5. Current gate snapshot (2026-12-16) — plan only

| Condition | Current state | Consequence |
|---|---|---|
| CANDIDATE-02 accepted / HDR D-07..D-10 approved | yes (existing recorded decisions) | prerequisites can be planned; cannot be changed here |
| VAL-06 PASS / Human accepted | **yes — 19/19 PASS accepted 2026-12-16**; original Batch B acceptance record commit `fc2f7c1f…` | prerequisite for VAL-07 and VAL-09 satisfied in principle |
| H-B04 (who may ACCEPT/REJECT; same group; record/revoke) | **OPEN — not decided (four questions)** | **VAL-09 cannot be fully executed**; VAL-10 is BLOCKED behind VAL-09 |
| H-C01 (D-07 provider capability combination/lookup result rules) | **OPEN — clarification requested** | affected VAL-07 capability cases cannot claim PASS pending answer; fail-closed candidate used for planning |
| H-C02 (D-08 fencing token increment domain) | **OPEN — clarification requested** | cross-Attempt VAL-08 cases V08-19..24 conditional/cannot claim PASS pending answer |
| H-B02 (business revocation/replacement/re-accept finality) | **OPEN — outside Batch C** | not tested/decided; V09-15 only record-level immutability |
| GAP-07-02 (Provider-call-level idempotency key undefined) | **OPEN design gap** | R2 does not invent a Provider-call key; do not share attempt key across calls; V07-37..43 |
| GAP-09-02 (AcceptanceDecision idempotency key/fingerprint contract) | **OPEN design review** | candidate contract 04 §3.2/V09-30..36; unresolved → no idempotency PASS |
| GAP-09-03 (decidedAt generation responsibility) | **OPEN design review** | R3 candidate caller-generated fixed decidedAt; if rejected no idempotency PASS (V09-42..44) |
| GAP-09-04 (permission revocation vs read/replay historical idempotent result) | **OPEN — not decided** | R3 does not expand/narrow H-B04; revoked-read scenario not claimed PASS |
| GAP-09-05 (cross-identity decision-existence side-channel) | **OPEN — residual risk** | R4 generic denial prevents content/ref leak but not existence distinction; no claim eliminated; V09-52; no new read/H-B04 policy |
| GAP-10-01 (Batch/Item test mapping) | **OPEN design review** | R2 proposes test-only mapping; rejected/unverified → VAL-10 conclusion BLOCKED |
| Batch C H-06 execution authorization | **NOT GRANTED** | no VAL-07/08/09/10 can start |
| VAL-07 → VAL-08 | VAL-07 NOT RUN | VAL-08 BLOCKED until VAL-07 PASS |
| VAL-08 + VAL-09 → VAL-10 | both NOT RUN | VAL-10 BLOCKED |
| Batch C validation results | **all four NOT RUN** | this package is a plan candidate only |

A plan is not an approval, and Human acceptance of Batch B results is not H-06 Batch C authorization. No "assumed PASS" exists in this plan.

## 6. In scope (only after all relevant gates)

- Test-only design/contracts and test matrix for VAL-07..10; once authorized only: isolated test-only harnesses, fault injection, fake clock, synthetic records, temp data, evidence and reports.
- Validation scope is exactly the accepted CANDIDATE-02 content for these four cards; no new/renamed acceptance criteria. R1/R2/R3/R4 add test details (capability matrix, evidence records, cross-Attempt cases, acceptance-decision audit/idempotency/auth boundary/decision ownership and Batch/Item mapping) without replacing/weakening original criteria.
- Test-only artifacts would be located in a new isolated research namespace (proposed `research/g1-batch-c/`, not created here); they must not be imported by `src/` or production.

## 7. Out of scope / strict non-goals

- No production implementation, production Schema/DB/migration, real Redis, real Provider/API key, production data/assets, new dependency or environment change; no network/Tailscale/Funnel/Serve/NAS.
- No Batch D/E/F, P0.5-05, or any VAL-11..21 here.
- No change to HDR, decision-register, original Validation Plan, CANDIDATE-02, Batch B R3/archives/acceptance, A-R, histories; no PR/merge/tag; no change to main (candidate publication is on a separate review branch only).
- **H-B02 is OPEN** (business revocation/replacement/re-acceptance finality); it is out of Batch C scope and is not decided here. No H-B04 role/person is presumed or decided; no H-C01/H-C02 clarification is presumed decided.
- Human requests remain: **H-B04** OPEN (four-question ACL/authority decision for VAL-09), **H-C01** (D-07 capability combinations) and **H-C02** (D-08 token increment domain): see `02`, `03`, `04`, `07`. These are clarification requests, not amendments to D-07/D-08 and not new dependency edges. R4 requests no new business policy decision; H-B02 stays OPEN/out-of-scope. H-06 execution authorization is separate, not granted.

## 8. Evidence classes — never upgrade a claim across classes

| Tag | What it may prove | What it must not be used to claim |
|---|---|---|
| **S** sequential state-machine | deterministic single-process state transitions, guards, idempotent replay ordering | real concurrency safety, durability, fencing under races |
| **T** transaction atomicity | all-or-nothing behavior of the tested reference store commit via fault injection (pre-commit / after-first-write rollback) | database ACID/durability, distributed transaction, actual production storage |
| **R** race/interleaving | controlled interleaving produced by a test scheduler/barrier; at-most-one winner in the modeled store | real multi-worker concurrent safety, wall-clock races, production DB isolation level |
| **P** persistence/crash simulation | a temp file-backed reference store can be reloaded after simulated stop and restores state | real database durability, fsync/disk failure, real process kill recovery |
| **F** fencing writer authority | lease/expiry/token stale-write rejection in the modeled store | proof of real distributed clock/lease correctness or production implementation |
| **C** contract/negative | input/schema/contract boundary rejects, requestId/usage classification | proof that a real Provider or production system behaves that way |

Every case in `06` (R1 additions V07-19..36, V08-19..24, V09-17..29, V10-15..20; R2 additions V07-37..43, V09-30..36, V10-21..28; R3 additions V09-37..44; R4 additions V09-45..53) carries its strongest class and its explicit permitted claim. In particular: **S/R/P/T/F do not establish actual database durability, crash recovery, or real concurrent safety.** Those remain limitations of this Batch C design and must be reported as such in any future validation report.

## 9. What future execution would deliver (not now)

After H-06 + relevant prerequisites, the planned evidence would be: per-VAL result reports, per-case PASS/FAIL/BLOCKED records for all 148 cases, raw snapshots/logs/fault traces/clock traces/hashes, environment/commands/versions, an index and integrity manifest, a Batch C completion/blocker report, and explicit Human/next-review stop point. All items in this package are **NOT RUN** until then.

**STOP POINT: this candidate awaits ChatGPT independent review. No execution authorization exists.**
