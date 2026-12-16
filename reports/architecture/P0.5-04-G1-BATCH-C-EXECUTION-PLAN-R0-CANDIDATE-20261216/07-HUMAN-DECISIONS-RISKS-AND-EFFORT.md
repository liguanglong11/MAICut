# 07 — Human Decisions, Risks and Effort — Batch C R0 CANDIDATE

**CANDIDATE ONLY — NO DECISION BELOW IS MADE; H-B04 IS OPEN; H-06 BATCH C IS NOT GRANTED.**

## 1. Human decisions and their strict distinction

| Item | Type | Current state | Required before |
|---|---|---|---|
| **H-B04 — who may perform Human acceptance (D-09)** | **Business/role decision requested from Human** | **OPEN — unresolved** (deferred from Batch B to VAL-09/D-09) | VAL-09 execution; therefore VAL-10 (via VAL-09) |
| H-06 — Batch C execution authorization | Execution authorization (not a business policy decision) | **NOT GRANTED** | any VAL-07/08/09/10 execution or test-only harness |
| Test-only harness authorization for Batch C | Included in the Batch C H-06 scope request; separate extra authorization required by CANDIDATE-02 | not granted | any prototype/harness work |
| Future production implementation authorization | Completely separate later decision | Not requested / not granted | any real implementation/migration after validation |
| D-07, D-08, D-09, D-10 substantive decisions | Already approved by HDR/E5/E6 | unchanged; no re-decision requested here | — |
| H-B02 business revocation/replacement of AcceptedTaskResult | Out of Batch B/C scope; not decided | not reopened; do not infer a policy | would need its own Human decision, not this plan |
| H-B01/H-B03/H-06 Batch B | Earlier accepted decisions | unchanged; Batch B acceptance is not a Batch C authorization | — |

**No other new Human decision is requested in this candidate.** H-B04 is the only open business decision; the H-06 authorization is a separate execution gate, not a substitute for H-B04 and not granted by ChatGPT review or by this plan.

## 2. H-B04 — concise Human Decision Request

**See the full request in [04 §2](04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md). In short, Human is asked:**

> Which named Human actor(s) may perform the explicit D-09 acceptance action that creates `AcceptedTaskResult` (and the corresponding explicit human rejection decision), and under what minimal authority/audit rule?

**Candidate recommendation (NOT accepted, NOT in force):**

1. An explicit **allowlist of named individual Human actors** (`ActorRef {kind:'human', id:<stable id>}`), supplied by the Human — not a role label, not “project owner/admin/operator/developer”, not a shared token, service account or agent. No such role is assumed authorized.
2. **Least privilege:** only explicit D-09 accept/reject of a QC-PASS, current, SUCCEEDED candidate; cannot bypass QC/hash/current-attempt guards, edit an accepted record, cancel tasks, grant others or change rules. Unauthorized attempt rejected and audited without state change.
3. **Auditable action:** who (`acceptedBy`/`rejectedBy`), when (UTC), why (written reason), and links to taskId, attemptId, outputRef/hash, QC record and decision/result record; append-only; duplicate is atomic/idempotent with at most one accepted.
4. Only an explicit later Human instruction may change the allowlist/revoke authority; no auto inheritance or self-grant.
5. Test-only synthetic actor IDs do not prove production authentication/RBAC/SSO; that remains future implementation.

**Until Human records H-B04: H-B04=OPEN, VAL-09=NOT RUN / NOT FULLY EXECUTABLE, VAL-10=BLOCKED.** The candidate plan will not name any acceptor itself. If Human selects another policy, Human must state its exact role/membership/authentication basis and the plan must be revised.

## 3. Separate design gap — GAP-09-01 (not a Human policy decision)

CANDIDATE-02 VAL-09 requires accepted evidence “acceptedAt/By/**理由**齐全” and audit “谁、何时、为什么”. The accepted Batch B `AcceptedTaskResult` schema has acceptedAt/By/qc but **no dedicated reason field** or separate acceptance-decision record. This is recorded for design review rather than silently fixed: recommended test-only candidate is an append-only `AcceptanceDecision` audit record (see 04 §3); if not accepted, VAL-09 cannot claim PASS on “理由齐全”. No current accepted model/decision is modified by this plan. This gap is not a decision to be presumed; it must be resolved before VAL-09 execution/criteria sign-off.

## 4. Risk register (candidate)

| Risk | Impact | Mitigation / stop |
|---|---|---|
| H-B04 remains unresolved | VAL-09 cannot fully execute; VAL-10 blocked; batch incomplete | Human decision before VAL-09; synthetic role not allowed to replace; record open |
| Acceptance “reason” missing from accepted schema (GAP-09-01) | cannot meet original VAL-09 audit criterion | recorded design gap; candidate AcceptanceDecision requires review; no weakening |
| requestId evidence record absent from accepted TaskAttempt (GAP-07-01) | cannot claim per-attempt requestId audit required by VAL-07 | idempotency key is derived; propose test-only AttemptCallEvidence for review; no silent criterion drop |
| Sequential/controlled-interleaving test overclaimed as real concurrency | false confidence; invalid PASS | always label R/S; separate cases; no production multi-worker/DB-isolation claim |
| In-memory/temp file reload overclaimed as durability/crash recovery | false reliability claim | label P; report limits; real DB durability not validated here |
| Outbox and queue not one atomic transaction (original D-07 risk) | crash could lose hint or duplicate delivery | persist outbox in business store; test crashes; no queue-as-truth; report known gap |
| Fence token persistence or clock drift unresolved | stale writer could later pass if counter resets/config changes | monotonic persisted fence; fake clock; reload before/after tests; no real clock proof |
| Retry storm / infinite retry | cost, duplicate side effects | classification + cap + backoff + dead-letter + manual retry; fail triggers |
| Acceptance done by unlisted role or shared token | unauthorized business acceptance | H-B04 named-person allowlist; deny + audit; no role inheritance |
| Partial recovery rewrites accepted items / miscounts summary | duplicate accepted, wasted cost, false partial_success | protection cases; hashes; exact summary counts; dependency map |
| Baseline/drift/unauthorized edits | evidence contamination | baseline hashes recorded; separate review branch only; no production edits; stop if baseline changed |
| Real Provider/credential/data accidentally touched | cost/leak/invalid environment | synthetic only; fake Provider/renderer; temp `MAICUT_DATA`; zero real network flags |
| Evidence not comparable across levels | wrong result aggregation | per-case class + expected/forbidden + raw evidence; original criteria mapping |
| Estimates insufficient (new harness / H-B04 wait) | schedule slip | 2–4 base + explicit review/rework buffer; waiting not included; not a promise |

## 5. Effort (planning only; not commitment)

CANDIDATE-02 Batch C estimate: **2–4 person-days** (original route table). This candidate retains that range as base and splits it roughly:

| Work item | Base planning range (person-days) |
|---|---:|
| VAL-07 outbox/idempotency/requestId harness + cases + evidence | 0.6–1.2 |
| VAL-08 lease/fencing/retry/dead-letter harness + cases + evidence | 0.6–1.2 |
| VAL-09 QC/acceptance + H-B04-boundary tests + evidence (dependent on decision) | 0.4–0.8 |
| VAL-10 N=3 item recovery harness/cases + evidence | 0.4–0.8 |
| **Base subtotal** | **2.0–4.0** |
| Explicit **review/rework buffer** (not additional validation scope; not implementation) | 1.0 |
| **Planning envelope** | **3.0–5.0** |

Excluded: waiting for ChatGPT review/Human decisions (notably H-B04), any production implementation/DB/migration, new dependencies, real Provider use, Batch D–F/P0.5-05. No calendar date is promised. If H-B04 unresolved, VAL-09/10 cannot begin; VAL-07/08 work may be separately authorized but don't imply the other two are done. If an error requires reopening D-07..D-10 or HDR, that is a Human decision, not an estimate absorb.

## 6. Next step

ChatGPT independent review of this R0 candidate → Human resolves **H-B04** and separately decides whether to grant **H-06 Batch C execution authorization** (and test-only harness scope) → if granted, execute only authorized VALs in dependency order; stop for review after results. No current authorization to execute.
