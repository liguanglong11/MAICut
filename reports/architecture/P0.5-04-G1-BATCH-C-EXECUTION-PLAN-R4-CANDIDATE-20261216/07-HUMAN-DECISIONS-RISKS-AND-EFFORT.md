# 07 — Human Decisions, Risks and Effort — Batch C R4 CANDIDATE

**R4 CANDIDATE — NO DECISION BELOW IS MADE; H-B04/H-C01/H-C02 OPEN; H-B02 OPEN; H-06 NOT GRANTED.**

## 1. Decision status table (R4)

| Item | Type | Current state | Required before |
|---|---|---|---|
| **H-B04 — who may ACCEPT / REJECT (D-09)** | **Human decision requested (four questions)** | **OPEN — unresolved; no names/roles designated** | VAL-09 execution; VAL-10 via VAL-09 |
| **H-C01 — D-07 Provider capability-combination/lookup-result clarification** | **Human clarification requested** | **OPEN** — D-07 wording not unique for 2×2 combos/results | VAL-07 capability-affected cases; expected behavior depends on answer; affects PASS claim |
| **H-C02 — D-08 fencing-token increment domain** | **Human clarification requested** | **OPEN** — D-08 does not uniquely define domain | cross-Attempt VAL-08 cases V08-19..24 / D-08 cross-Attempt PASS claim |
| H-B02 — business revocation/replacement/re-acceptance finality of AcceptedTaskResult | Business policy decision | **OPEN, outside Batch C; not tested or decided** | any future business finality/replacement work (not this batch) |
| H-06 — Batch C execution authorization | Execution authorization | **NOT GRANTED** | any VAL-07/08/09/10 execution or test-only harness |
| Batch C test-only harness authorization | Included in H-06 scope; extra auth required | not granted | prototype/harness work |
| Future production implementation authorization | Separate later decision | Not requested / not granted | production implementation/schema/DB etc. outside Batch C |
| D-07/D-08/D-09/D-10 substantive decisions | Approved by HDR/E5/E6 | unchanged | no re-decision requested by this plan |
| H-B01/H-B03 earlier decisions | accepted | unchanged | — |

No other Human business decision is requested. H-C01/H-C02 are clarification requests because the accepted decision text does not uniquely determine a rule; they must not be treated as approvals by this candidate. H-B04 is still a precondition; the H-06 authorization is separate and not granted by plan review.

## 2. Human Decision Requests

### 2.1 H-B04 — four separate questions (see `04` §2 for full text)

1. **Who may execute ACCEPT?**
2. **Who may execute REJECT?**
3. **Are ACCEPT and REJECT performed by the same named Human group?** Do not assume yes.
4. **How are these permissions recorded, granted and revoked?**

Recommended candidate only: **separate named-Human allowlists** for ACCEPT and REJECT; they may coincide only if Human explicitly says so. Each is an explicit `ActorRef {kind:'human', id:<stable id>}`; no inferred project owner/admin/operator/developer/agent/shared-token permission; no fictional names/IDs. Test-only synthetic actor IDs do not prove production authentication/RBAC. Until answered: **H-B04 OPEN, VAL-09 NOT FULLY EXECUTABLE, VAL-10 BLOCKED**.

### 2.2 H-C01 — D-07 Provider capability combinations and lookup results (OPEN)

D-07 approves “timeout 先查/按 requestId 对账再决定是否重试；不盲目重发；Provider 不支持查询或幂等→UNKNOWN、人工”. It does not uniquely spell out the atomic combinations of `lookupSupported` and `requestIdempotent`, nor every lookup response. Please clarify: (1) does “不支持查询或幂等” mean missing **either** capability→manual, or missing **both**, or capability-specific; (2) is retry allowed after lookup `found-failure` without/with idempotency; (3) may `lookup=false, requestIdempotent=true` ever retry after timeout without lookup, or must it remain UNKNOWN/manual; (4) is lookup `not-found` proof of no side effect or ambiguous/manual; (5) may retry happen while lookup is `in-progress`? **R1 fail-closed pending answer:** no automatic retry in any combo; `lookup=false` cannot query; idempotency alone never authorizes retry; not-found/ambiguous/in-progress remain unresolved/manual. This is a proposed plan rule only — not a change to D-07. Full matrix is in `02` §2.1–2.2.

### 2.3 H-C02 — D-08 fencing-token increment domain (OPEN)

D-08 says each attempt has `leaseOwner + leaseExpiresAt + 单调递增 fencingToken` and old workers must not succeed after lease expiry, but it does not define the domain of “单调递增”: per-Attempt, per-Task across Attempts, per-resource or global. Please confirm which, and explicitly whether a new Attempt of the same Task must get a greater token and reject an old Attempt's old token after the old Worker resumes. R1 candidate for cross-Attempt scenarios: **per-Task, never-reset sequence** — not an approved D-08 amendment; H-C02 must confirm. Until answered: cross-Attempt cases V08-19..24 are conditional/BLOCKED and cannot establish D-08 PASS on that point. See `03` §2.1.

## 3. Design gaps/decisions awaiting ChatGPT/Human design review (not new business policy)

- **GAP-09-01 (R1-03)** — accepted `AcceptedTaskResult` lacks reason; `CandidateRejection.reason` is optional and cannot be treated as a guarantee. R1 candidate: test-only append-only `AcceptanceDecision` covering ACCEPT and REJECT, required non-empty reason, ActorRef/UTC/task/attempt/QC ref/output ref/hash, 1:1 link to `acceptedResultId` or existing `candidateRejectionId`, append-only/idempotent; one source of truth/no duplicate rejection. If not accepted without changing accepted model → GAP/BLOCKED; do not lower original VAL-09 “理由齐全”. See `04` §3, cases V09-17..24.
- **GAP-07-01 (R1-02)** — accepted TaskAttempt has no requestId/provider-call evidence field. R1 candidate: test-only append-only `AttemptCallEvidence` (taskId, attemptId, logicalCallId, capability, requestId, idempotencyKey, callStatus/reconciliationResult, providerRef/resultEvidence, recordedAt/source); multiple logical calls per Attempt permitted; unique requestId per logical call; lookup uses original; no silent regeneration; queries/verification defined. No production TaskAttempt field added. See `02` §2.3, cases V07-29..36.
- **GAP-10-01 (R1-07)** — R0's implied Item=ProductionTask is withdrawn. R1 candidate: Batch container + three independent Items with own state, attempt lineage, output, recovery record, derived partial_summary, dependency declaration; no production schema claim. Any alternative three-ProductionTask model needs documented equivalence and review. See `05` §2.1, cases V10-15..20.

These are not additional Human policies and not approved schema; they require explicit review before their dependent VAL PASS can be claimed. If resolution requires changing an accepted D decision/model, stop and escalate; do not weaken original criteria.

- **GAP-07-02 (R2-01)** — D-07 does not define a **Provider-call-level idempotency key**. R2 separates the attempt-level `taskId:attemptNo` key from a provider logical call (`logicalCallId`) and `requestId`; it does not invent or require a provider-call-level key. Do not assume distinct calls can safely share a Provider idempotency key. No H-C01 decision presumed. See `02` §2.4, cases V07-37..43.
- **GAP-09-02 (R2-03)** — AcceptanceDecision operation key/fingerprint contract is a test-only candidate; safe key/fingerprint requires review. `decisionKey=taskId:attemptId`, request-fingerprint fields/ordering are defined in `04` §3.2. If rejected/unresolvable, no idempotency PASS claim, BLOCKED. Does not alter H-B02.
- **GAP-10-01 (R2-02)** — R2 now supplies an explicit test-only mapping candidate: Batch 1:N Item, Item 1:1 ProductionTask, ItemAttempt 1:1 TaskAttempt, acceptedItemResultId↔AcceptedTaskResult 0..1. This is still **review-pending**, not approved architecture. If mapping rejected, GAP-10-01 remains OPEN and VAL-10 complete conclusion BLOCKED. See `05` §2.1.
- **GAP-09-03 (R3-01)** — D-09 does not state who generates `decidedAt`; R3 candidate test-only rule: caller generates it on first request and fixes it for retry. If rejected, no idempotency PASS claim. See `04` §3.2, V09-42..44.
- **GAP-09-04 (R3-01)** — whether permission revocation removes a former authorized Human’s ability to read/replay their own historical idempotent result is unresolved. R3 does not expand/narrow H-B04 or decide this read rule; revoked-read scenario is not claimed PASS.
- **GAP-09-05 (R4-01)** — cross-identity decision-existence side-channel remains: an authenticated non-owner gets generic denial (no content/reference/conflict), but a no-record path continues to first-decision flow and may be observably different. R4 does not claim existence leakage fully eliminated, adds no global read/H-B04/H-B02 permission; minimal follow-up is a Human decision on accepting residual risk or a separate uniform non-disclosing visibility policy. See `04` §3.4, V09-45..53.

## 4. Risks and unresolved issues (R4)

| Risk | Impact | Mitigation / stop |
|---|---|---|
| H-B04 unresolved / ACCEPT≠REJECT authority | VAL-09 cannot execute; maybe REJECT path missing | four questions before execution; separate allowlists; no inference; audit each action |
| H-C01 capability combinations ambiguous | wrong retry allowed; no valid PASS claim | fail-closed no auto retry; explicit lookup only; record H-C01; revise only via Human decision |
| H-C02 token domain undefined | cross-Attempt stale worker could be accepted or proof invalid | candidate per-Task monotone; record domain; conditional cases; H-C02 before claim |
| GAP-09-01 acceptance reason absent; CandidateRejection.reason optional | cannot meet original VAL-09 audit criterion | candidate AcceptanceDecision review; no relying on optional reason; if unresolved BLOCKED |
| GAP-07-01 requestId evidence absent in TaskAttempt | cannot prove per-attempt requestId audit | candidate AttemptCallEvidence; missing evidence invalid; no schema change |
| GAP-10-01 Item model not proven = ProductionTask | invalid assumption / architecture drift | Batch container + Items; optional ProductionTask mapping needs equivalence review; no silent assumption |
| H-B02 revocation/replacement remains OPEN | mixing business policy into immutability validation | V09-15 only record in-place immutability; no business finality conclusion; H-B02 external |
| sequential/controlled-interleaving overclaimed as real concurrency | false PASS conclusion | class R/S labels; no real multi-worker/DB isolation claim |
| in-memory/temp file reload overclaimed as durability/crash recovery | false reliability claim | class P; report boundary; no production DB proof |
| outbox/queue not atomic (D-07 risk) | lost hint or duplicate delivery | persist outbox in reference store; crash tests; queue not truth |
| token persistence/clock drift | stale writer after reset | monotonic persisted counter; fake clock; H-C02 domain; reload tests |
| retry storm / idempotency-as-permission | duplicate side effect | classification+cap+backoff+dead-letter; idempotency not permission; H-C01 |
| unauthorized acceptor/rejecter or shared token | unauthorized accepted/rejected state | H-B04 named-person action lists; deny+audit; no role inference |
| partial recovery rewrites accepted Items / miscount | duplicate accepted, wasted work | Item hashes preserved; exact summary; dependency declaration; no blanket retry |
| baseline drift / evidence contamination | invalid evidence | record base hashes; separate review branch; no production/network; stop on drift |
| GAP-07-02 Provider-call-level idempotency key undefined | shared-key assumption could duplicate Provider effects | no invented key; attempt key not shared as provider key; per-call logicalCallId/requestId distinct; separate review |
| R2-02 SUCCEEDED counted as accepted / BatchSummary second truth | false acceptance / inconsistent counts | executionState vs Item.acceptance separated; accepted only valid AcceptedTaskResult link; deterministic derived summary; invalid links fail |
| GAP-09-02 idempotency key/fingerprint ambiguous | duplicate AcceptanceDecision or wrong live-state guard | candidate decisionKey/fingerprint contract; V09-30..36; if not accepted BLOCKED/no idempotency claim |
| R2-02 Item/Task mapping rejected | VAL-10 cannot claim completion | explicit candidate mapping; no default Item=ProductionTask; GAP-10-01 OPEN; VAL-10 BLOCKED if unaccepted |
| R3 authentication omitted before idempotent lookup | unauth caller can read decision/result refs via existing key | auth fixture + principal==decidedBy before lookup; V09-37..41; auth failure no leak |
| R3 decidedAt regeneration treated as same request | conflicting/inconsistent idempotent replay | fixed decidedAt in fingerprint; mutation → conflict; V09-42..44; GAP-09-03 |
| R3 revocation read rule ambiguous | H-B04 expansion/narrowing without decision | record GAP-09-04; do not claim revoked-read PASS |
| R3 authorization vs replay confused as new action | unnecessary/unauthorized re-execution or access leak | H-B04 allowlists checked only first creation; only same authenticated principal can replay; V09-37..41 |
| R4 cross-identity decision lookup leaks content/ref via conflict | confidentiality; unauthorised reading of accepted result/rejection references | Decision ownership after lookup before fingerprint; generic deny/no refs/not conflict/no write; V09-45..53 |
| R4 existence side-channel remains | authenticated caller may infer record existence from no-record path difference | GAP-09-05 OPEN; no full-elimination claim; minimal Human decision; no global read/H-B04 expansion |
| estimate not valid after R1/R2 expansion | schedule risk | CANDIDATE-02 2–4 person-day base predates 43 R1 + 22 R2 cases; re-estimate after H-C01/H-C02 and design review; no commitment |
| real Provider/key/production data accidentally touched | cost/leak/invalid environment | synthetic only, fake Provider/renderer, temp `MAICUT_DATA`; stop if needed |

## 5. Effort (planning only; not commitment)

CANDIDATE-02's Batch C base estimate remains **2–4 person-days** (original route table). R1 added 43 cases, R2 added 22, R3 added 8, R4 adds 9 (total 148); that base was not an estimate for this expanded matrix. No reliable revised estimate should be set before H-C01/H-C02 and design review resolve scope. Prior R0/R1 envelopes are not carried forward as a promise; after decisions, re-estimate with review/rework buffer. Excluded: waiting for reviews/decisions, production implementation, dependencies, real Provider, Batch D–F/P0.5-05. No calendar promise.

## 6. Next step

ChatGPT independent review of R4 candidate → Human resolves H-B04 (four questions), H-C01 and H-C02; separately decides H-06 Batch C execution authorization → if granted, execute only authorized VALs in dependency order and stop for review. No current execution authorization.
