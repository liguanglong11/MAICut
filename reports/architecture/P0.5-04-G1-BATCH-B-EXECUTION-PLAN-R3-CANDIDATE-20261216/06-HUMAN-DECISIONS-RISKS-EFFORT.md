# 06 — Human Decision Required, Risks, Dependencies & Effort (R3 CANDIDATE)

> **R3 CANDIDATE. No decision below has been made or is presupposed by this plan. H-06 Batch B execution authorization is NOT granted here.** R3 adds no new Human decision and changes no decision in this list: current Human questions remain **H-B01 and H-B03**; H-B02 and H-B04 are not Batch B blockers. R2 rejection/retry and R3 idempotent-replay semantics are candidate design details for the existing design review, not approved business rules.

## 1. Human Decision Required (R1)

### 1.1 Current decision summary

| ID | R1 status | Topic | Blocks current Batch B? |
|---|---|---|---|
| H-B01 | **Human decision requested** — design-review choice | Recommended four-state ProductionTask vocabulary (no `EXPIRED` TaskStatus); explain OPEN/AWAITING_ACCEPTANCE/ACCEPTED/CANCELED/EXPIRED/UNKNOWN | It is the existing Human design-review question for VAL-05; not a new gate. `AWAITING_ACCEPTANCE` remains candidate until confirmed. |
| H-B03 | **Human decision requested** | Scoped, expiring legacy Provider direct-call migration exception with complete enumeration and named migration owner | Needed before VAL-14 can conclude PASS; absence → BLOCKED, not automatic pass. |
| H-B02 | **Revised — no current decision required** | Record immutability vs business revocation/replacement finality | No: record immutability is candidate data rule; revocation/replacement is explicitly outside Batch B. |
| H-B04 | **Moved to VAL-09 / D-09** | Which human roles may accept (`acceptedBy` authority) | No for VAL-06: it validates field/type/reference only; authority remains for VAL-09/D-09. |

These are not new gates beyond accepted CANDIDATE-02. H-B01 and H-B03 are questions inside the already-required Human design/interface review; H-B02/H-B04 do not block this batch. ChatGPT review is the requested review step, not another formal gate. H-06 authorization is still separately required and not granted by this document.

**R2 note:** no H-B01 vocabulary change is requested; the four-state TaskStatus remains the R1 recommendation. R2 **does not add a `REJECTED` or `RETRYING` TaskStatus**: rejection is a Task-owned `CandidateRejection` append-only record plus a derived Reconcile condition; the explicit retry creates a normal new `PENDING` TaskAttempt (`attemptNo+1`, `retryOfAttemptId`, `createdBy`). This is candidate design to be reviewed, not an approved business rule.

**R3 note:** R3 clarifies only the idempotent-replay precedence for `rejectCurrentCandidate`/`retryRejectedCandidate`; it adds no Human decision, TaskStatus, field or object. The existing H-B01/H-B03 questions and all R1/R2 boundaries are unchanged.

### H-B01 — Task/Attempt vocabulary (R1 recommended: four task states)

- **Decision content:** confirm the recommended task vocabulary and the attempt vocabulary, including whether `AWAITING_ACCEPTANCE` is an explicit TaskStatus and whether `UNKNOWN` is an Attempt-only status.

| Candidate state | Meaning (R1 recommendation) |
|---|---|
| `OPEN` | The business task exists and is not yet awaiting acceptance. It may have no attempt or earlier failed attempts. It does **not** mean a delivery is due; that is a separate Reconcile decision. |
| `AWAITING_ACCEPTANCE` | A successful candidate exists and the task is awaiting the future D-09 QC + Human acceptance gate. It must not be re-executed or dispatched. |
| `ACCEPTED` | A business decision outcome: exactly one AcceptedTaskResult exists for the task (record immutability rule; not the same as a claim of eternal business irrevocability — H-B02). |
| `CANCELED` | Authorized business termination before acceptance; no new attempt or acceptance in this candidate. |
| `EXPIRED` | **Recommended NOT to be a TaskStatus.** It is a time condition/lifecycle attribute. R0 added it without a concrete policy; R1 removes it to avoid unnecessary state complexity. |
| `UNKNOWN` | **Not a TaskStatus**; TaskAttempt-level only for an ambiguous execution outcome/manual reconciliation hold. It is not success and does not automatically become retryable. |

- **R1 recommended set:** ProductionTask = `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED`; TaskAttempt = `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN`. `EXPIRED` is not a TaskStatus. An optional `deadlineAt` is a time attribute; a passed deadline is a **derived guard**, not an independently stored state. If a future expiry policy needs a terminal record, use an explicit authorized transition with reason (not reserved now) and a separate Human decision. Batch B defines no automatic timer.
- **Why:** `OPEN`, `AWAITING_ACCEPTANCE`, `ACCEPTED`, `CANCELED` each correspond to a real business distinction (before acceptance, awaiting acceptance, accepted outcome, human termination). `EXPIRED` adds a state without a distinct workflow/authorization requirement; folding it into a deadline guard/reason avoids unreviewed complexity. `UNKNOWN` belongs to the attempt where the ambiguous outcome occurs.
- **HDR/D-09 consistency:** D-05 mandates business-store ownership of Task/Attempt/Accepted and approval; D-06 mandates a `status` field but does not prescribe an `EXPIRED` enum; D-09's QC+Human acceptance gate is unchanged; D-08 lease expiry is not a TaskStatus. Removing a candidate `EXPIRED` state does not change any approved decision or pass criterion. **H-B01 is not approved until Human says so.**
- **If no decision:** the VAL-05 design review cannot be closed (and VAL-06 state tests cannot settle the enum) — still the existing design-review step, not a new extra gate. Do not mark the 4-state vocabulary “approved”.

### H-B02 — Record immutability vs business finality (revised; no current decision)

R1 separates two questions that R0 partially conflated:

1. **Record immutability (candidate data rule):** once an AcceptedTaskResult is created, its record is immutable in place; no field overwrite/deletion. Unique by `resultId`; at most one by `taskId` and by `attemptId` in this candidate. This is a data-integrity proposal for VAL-06, not by itself a statement about business revocation policy.
2. **Business finality (not decided):** whether an accepted decision may later be revoked, deprecated or replaced by a new result — and by whom. R1 does **not** infer “no” from (1). The candidate has no revoke/replace/supersession transition or schema; this is a deliberate Batch B scope limitation. `ACCEPTED` has no outgoing transition in the candidate state machine, but that is a modeled limitation, not a claim of permanent business irrevocability.

- **R1 minimal candidate rule:** accept record immutability + one accepted per task/attempt for VAL-06; state that revocation/replacement is **outside Batch B** and requires a later Human/D-09 decision. Do not settle the business revocation policy now.
- **If no further decision:** VAL-06 can still validate field shape, uniqueness, references, and record immutability. It must not report that “acceptance is forever irrevocable” or that “revocation is allowed”. No VAL-06/09 status should turn the absence of a feature into a policy conclusion.
- **D-06 / D-09:** unchanged. D-09 defines acceptance authority/gate; this R1 text does not add revoke/replace permissions or change who accepts.
- **Architecture direction:** no new direction. Revocation/replacement is out of current Batch B scope; future work would need its own decision.

### H-B03 — VAL-14 legacy Provider migration exception (full enumeration required)

- **Decision content:** whether to accept a **scoped, time-bound migration exception** for the currently existing direct Provider call sites in VAL-14's static-audit criterion. Validity of the exception does not mean the unified five-capability Provider migration is complete.
- **R1 recommended option:** accept the exception only with the complete enumerated scope below, an explicit expiry, and a named migration owner; otherwise VAL-14 stays BLOCKED on the static-audit criterion. Under no option is production code changed in Batch B.
- **Why:** D-14's pass criterion explicitly allows “0 bypass, or each bypass has a Human-accepted migration exception.” Batch B is contract/fake-only; an exception makes the limitation explicit rather than falsely claiming migration.

#### Complete existing call-site inventory (read-only; current `src`/`scripts`, 2026-12-16)

The inventory below is every current model-call path found by read-only search for DashScope endpoints and API-key reads. **8 direct src modules + 2 direct evaluation scripts = 10 direct modules; 6 local `apiKey()` wrappers plus `videoretalkApiKey()`; plus the specialized lipsync interface path.** No call was executed.

| # | Module | Capability | Entry → call path (current) | Current wrapping / exception disposition |
|---:|---|---|---|---|
| 1 | `src/chat/llm.ts` | text | `llmIntent()` → direct `fetch` to DashScope `/compatible-mode/v1/chat/completions` | **Direct**; needs exception |
| 2 | `src/compliance/adjudicate.ts` | text | `adjudicate()` → direct fetch to same chat-completions endpoint | **Direct**; needs exception |
| 3 | `src/text/translate.ts` | text | `translateBatch()` → direct fetch to same chat-completions endpoint | **Direct**; needs exception |
| 4 | `src/tts/qwen.ts` | tts | `synthesize()` → direct fetch to multimodal-generation generation + audio download | **Direct**; needs exception |
| 5 | `src/asr/realtime.ts` | asr | `transcribePcm()` → direct `wss://dashscope.aliyuncs.com/api-ws/v1/inference` WebSocket | **Direct**; needs exception |
| 6 | `src/assets/embed.ts` | embedding | `embed()` → direct fetch to `/compatible-mode/v1/embeddings` | **Direct**; needs exception |
| 7 | `src/ai/image-to-video.ts` | vision / image-to-video | `imageToMotion()` → `uploadTempFile()` + submit `/api/v1/services/aigc/video-generation/video-synthesis` + poll `/api/v1/tasks/...` + download | **Direct**; needs exception |
| 8 | `src/ai/videoretalk.ts` | vision / video-retalk | `uploadTempFile()`, internal submit/poll, `videoretalkProvider.create/poll()` → DashScope uploads/tasks | **Direct internals behind `LipSyncProvider`**; specialized interface is not the D-14 five-capability interface → still needs exception/migration |
| 9 | `scripts/model-bakeoff.ts` | text (evaluation) | direct chat-completions call (local evaluation script, no interface) | **Direct script**; included in exception if scripts are in scope; not production runtime |
| 10 | `scripts/tts-ab.ts` | tts (evaluation) | direct calls to multimodal-generation and SpeechSynthesizer endpoints | **Direct script**; included in exception if scripts are in scope; not production runtime |
| — | `src/ai/lipsync.ts` | vision / lipsync orchestration | calls `LipSyncProvider.create/poll` through the narrow lipsync-specific interface (no direct fetch) | **Special-purpose interface-wrapped, not the D-14 five-capability Provider**; still needs migration, not a direct call |
| — | `src/server/system.ts` | config check only | tests whether `DASHSCOPE_API_KEY` is configured; **no network/model call** | Not a call site; no exception needed |

- The six local `apiKey()` wrappers are in `src/chat/llm.ts`, `src/compliance/adjudicate.ts`, `src/asr/realtime.ts`, `src/tts/qwen.ts`, `src/text/translate.ts`, `src/assets/embed.ts`; `src/ai/videoretalk.ts` exports `videoretalkApiKey()` (used by image-to-video too). Repeated credential access is a baseline finding; no credentials are read or printed by this planning task.
- `src/server/system.ts` is a configuration check only; no model call, not covered by an exception. No AI SDK/LiteLLM/gateway or Node change was found.
- **Scope of a candidate exception:** exactly the **10 direct modules above (8 src + 2 scripts)** plus the specialized lipsync path (`src/ai/lipsync.ts` + the `videoretalkProvider` interface path that invokes direct endpoints); no new files/modules, no new call sites, no new endpoints, no new provider; any new direct call is a violation and needs reuse of the unified interface. The exception is a temporary acknowledgment of existing legacy bypass, **not** a redesign of D-14 and not a permission for future code.
- **Candidate expiry:** **2027-01-15 23:59 Asia/Shanghai** (or earlier if the exception is revoked / a migration is completed); **no automatic renewal**. A renewed exception requires a new explicit Human decision. If Human grants it after that date, the grant must set a new date.
- **Migration responsibility:** Human must name a **migration owner** (role/person) in the grant. The owner must record a migration plan and status by the expiry; the plan must map every module above to the five-capability interface and include a no-new-bypasses check. Batch B does not implement migration. If the owner/plan is missing, the exception lapses (VAL-14 criterion remains unsatisfied/BLOCKED, not PASS).
- **What the exception does not mean:** it does not make the unified Provider migration complete; does not remove the bypass; does not change D-14's architecture direction (Node 20.19.5; DashScope direct first phase; no AI SDK/LiteLLM/gateway); does not authorize production edits. The VAL-14 report must say “exceptions for enumerated legacy call sites,” not “all calls use the interface”.
- **If no exception:** VAL-14's static-audit criterion is unsatisfied -> report BLOCKED/FAIL per CANDIDATE-02 status policy, not PASS. A contract/fake PASS is not the same as the full VAL-14 PASS.
- **If no decision:** VAL-14 cannot be concluded; downstream VAL-15/16/20 remain blocked on VAL-14; no automatic workaround.

### H-B04 — Accepting authority moved to VAL-09 / D-09 (not a Batch B blocker)

- **R1 decision status:** **deferred** to VAL-09/D-09. **VAL-06 only verifies `acceptedBy`'s field presence, `ActorRef` shape/type, reference validity and data constraints.** It uses synthetic actor IDs; it does not determine which real team roles (or named people) may accept.
- **Still required later:** D-09 calls for a Human-designated acceptor authority before the execution of acceptance tests. That designation is to be made for VAL-09/D-09, not as a precondition for VAL-06 schema validation. Record it in the eventual VAL-09 record; do not imply it is already established.
- **No effect on VAL-06:** no decision needed here for the field/type tests. A VAL-06 PASS must not be read as “who may accept has been decided.”
- **Architecture direction:** no new direction; it is a governance/acceptance-process question for D-09.

## 2. Dependencies (technical/decision)

| Dependency | Status | Effect if absent |
|---|---|---|
| Accepted CANDIDATE-02 + formal HDR (D-05/D-06/D-14/D-09) | present; hashes recorded | baseline invalid; do not proceed |
| A-R completed or Human waiver (accepted-plan gate) | A-R report exists; VAL-01/02 BLOCKED remain; no automatic Batch B permission | B not authorised; don't start |
| H-06 explicit Batch B authorization | **not granted** | no testing/prototypes |
| D-05 design sign-off (or Human waiver) | not done | VAL-06 cannot start; per candidate precondition (not a new gate) |
| H-B01 (four-state vocabulary) and H-B03 (exception) | not decided; questions inside the existing Human review | relevant design/static criterion unresolved → BLOCKED; not an extra step |
| H-B02 record-vs-finality | candidate rule; no current decision needed; revocation/replacement outside B | no blocker; do not claim permanent finality |
| H-B04 acceptor authority | deferred to VAL-09/D-09 | no VAL-06 blocker; not yet determined for VAL-09 |
| Existing Vitest/zod/ioredis-mock/Node 20.19.5 | available (83 *.test.ts, local tools) | no need new dependency; if missing, do not install without authorization |
| no real Provider / network | required; fakes only | VAL-14 tests would be invalid if any real call occurs |
| Current code baseline facts in `01`/`02` | observed at main `d5b6a1b…`; not modified | if baseline changes materially, re-review before execution |
| Historical data migration | explicitly not in Batch B | do not turn validations into a data migration |

## 3. Effort estimate (planning only, not commitment)

| Work item | Person-days (approx.) | Assumption |
|---|---:|---|
| B1 VAL-05 design contract + review responses (no code) | 0.3–0.5 | read-only baseline sufficient; one review cycle |
| B2 VAL-06 schema/state tests (test-only) | 0.3–0.6 | after D-05 sign-off/waiver; existing zod/Vitest; negative cases included |
| B3 VAL-14 contract + fake tests + audit | 0.3–0.6 | no production adapter, no real provider, existing tooling |
| B4 consolidation/evidence/consistency report | 0.1–0.3 | evidence of this size |
| **Base work subtotal** | **1.0–2.0** | matches CANDIDATE-02's rough 1–2 person-day Batch B estimate |
| Review/rework buffer (explicit, not implementation) | **0.5** | one substantive review/rework cycle |
| **Planning envelope** | **1.5–2.5** | base 1.0–2.0 + buffer 0.5; not a schedule promise |

**R1 explanation of estimate difference:** the base work is scoped to the original CANDIDATE-02 rough range **1–2 person-days**. The extra **1.5–2.5** planning envelope consists of the original 1–2 base **plus an explicitly labelled 0.5 person-day review/rework buffer** — not additional validation scope, not extra implementation, not a schedule commitment. Review latency and future production migration are excluded. See `01` §8.

**R2 effect:** the R1 estimate is unchanged — base 1.0–2.0 person-days plus explicit 0.5 review/rework buffer = 1.5–2.5 planning envelope. R2-only documentation/12 added test cases are candidate design detail within that envelope; no new implementation or new validation budget is implied.

**Excluded:** production migration/implementation (incl. DashScope adapter), actual Provider tests/benchmarks (VAL-16), UI/e2e, data migration, real credentials, any dependency install, Batch C/D/E/F. Those need separate scope/estimate. Effort is not a commitment and no calendar date is set; waiting for ChatGPT/Human/authorization is outside this estimate.

## 4. Risk register (candidate)

| Risk | Impact | Mitigation / stop condition |
|---|---|---|
| Status vocabulary ambiguous / accepted too early | wrong VAL-06 schema; lock-in | Complete H-B01 in the design review; use the four-state R1 recommendation; pure transition tests; no queue status in task; invalid transitions rejected |
| Unnecessary state over-design (e.g. EXPIRED) | extra lifecycle complexity without policy | R1 removes EXPIRED as TaskStatus; use deadline guard/attribute only; add no automatic behavior |
| Conflating VAL-05 proof with reliability proof | overclaim outstanding (outbox/lease) | Keep D-07/08 out; only design + queue-loss proof; pass criteria scoped; no “exactly once” claim |
| Rejected SUCCEEDED candidate re-enters acceptance / cannot retry | R1 loop: Task OPEN + old SUCCEEDED → Reconcile sends back to acceptance, blocking next execution | R2 `CandidateRejection` + `REJECTED_AWAITING_RETRY_DECISION`; only explicit retry creates next attempt; `05` V05-RJ-01..12; no new TaskStatus |
| Idempotent replay blocked by stale revision/state or overwritten by conflict | client cannot safely retry; duplicate record/attempt risk | R3 lookup by op-scoped key precedes guards; fingerprint excludes expectedRevision; conflict = IDEMPOTENCY_CONFLICT; `05` V05-RJ-13..19 |
| Duplicate rejection/retry or partial retry transaction | duplicated records/attempts or Task in retry state without Attempt | one rejection per `(taskId,attemptId)`; unique `retryOfAttemptId`; single business transaction; sequential data-level only, no concurrency proof |
| Blanket re-enqueue after queue loss | re-running successful/awaiting/accepted tasks; duplicated cost | Reconcile state-combination table in `04` §1.3; positive/negative cases V05-POC-01,10–12; only OPEN+PENDING dispatch |
| `UNKNOWN` treated as success/auto retried | duplicate spend/accept wrong result | explicit UNKNOWN test; no auto retry; D-07 lookup/manual boundary; no accepted from UNKNOWN |
| Claiming record immutability implies irrevocable business finality | wrong governance expectation | R1-04 separation; document says record immutable, revocation/replacement not decided; no schema/transition claims |
| Cross-record uniqueness cannot be expressed in Zod alone | false PASS on uniqueness | Test repository/index in memory; document store-enforced invariants; negative duplicate/reference cases |
| Legacy data schema compatibility | accidental data migration/corruption | Batch B isolated new schema; no production data/migration; any adoption is later authorization |
| Provider abstraction leaks vendor details | future lock-in; D-15/16/20 brittle | Domain types no vendor; adapter owns endpoints/credentials; fake/provider-neutral tests; static import check |
| Current direct calls remain (10 modules incl. scripts) | VAL-14 static criterion ambiguity | Full H-B03 inventory; scope/expiry/migration owner; do not claim migration complete or change D-14 |
| Real provider/API key accidentally used in tests | credential leak/cost | no credentials in fake; assert no network; temp data; no provider SDK installed |
| Test-only prototype leaks into production path | regression/scope creep | separate research/ test-only namespace; not imported by src; no dependency; review diff |
| Hidden assumption that accepted equality uses timestamp only | duplicate accepted/multiple truth | uniqueness by task/attempt; record immutability; atomic accepted+task transition candidate |
| Scope/estimate underestimation | delay/review failure | Base 1.0–2.0 + explicit 0.5 review/rework buffer = 1.5–2.5; no implementation promised; stop before C/D/E/F |
| Human approval conflated with task authorization | unauthorised execution | this candidate clearly NOT approved/authorised; H-06 must be separately granted |
| Docs/decisions drift | using stale requirements | baseline hashes recorded; always re-read accepted CANDIDATE-02/HDR; old docs not normative |

## 5. Out-of-scope / what not to decide now

Do **not** ask Human to decide field naming (e.g. `goal` vs `objective`), test-runner choice, error code spelling, exact test data, source directory name or whether to use Vitest; these belong to the technical review and may be changed in a revised candidate without a decision. Do **not** expand the decision list to every implementation detail. Do **not** authorize `D-07`–`D-20`, data migration, cloud, provider spending or P0.5-05 in this discussion. The six DOC-CONFLICTs (from VAL-21 supplement) remain reported, unfixed and out of scope. **Do not decide or imply acceptance revocation/replacement** (H-B02) or **which roles may accept** (H-B04; defer to VAL-09/D-09) from this plan.

## 6. Recommended next step after ChatGPT review

1. ChatGPT independently reviews this R1 candidate and points out gaps.
2. Human resolves H-B01 (four-state vocabulary) and H-B03 (enumerated migration exception), records that H-B02/H-B04 are not Batch B blockers, then decides whether to grant a **separate H-06 Batch B authorization** within the proposed scope. R2 adds no new Human item; the rejection/retry design is reviewed with the existing candidate plan.
3. Only then: B1 (VAL-05 design) → sign-off/waiver → B2 (VAL-06) and B3 (VAL-14, can parallel) → B4 report. Stop for review. No automatic follow-on batch.
