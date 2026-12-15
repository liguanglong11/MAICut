# 05 — Batch B Test Scenarios & Acceptance Matrix (R1 CANDIDATE)

> **ALL TESTS NOT RUN.** R1 candidate test design only. No test file exists from this task; no test was executed. All identifiers are candidate case IDs for later evidence. R1 adds V05-POC-10..12 and narrows concurrency claims (see `08` R1-01/R1-02).

Test kinds used below:

- **DOC** — required documentary design review (no executable assertion).
- **SCHEMA** — pure type/Zod validation or pure state-transition tests; no server, no network.
- **POC** — isolated test-only queue-loss/rebuild prototype with a temp in-memory store and a stub/mock queue (no production Redis, no real queue/service).
- **CONTRACT** — isolated fake-provider contract tests using **no real network**/credential.

All fixtures are synthetic, temp or in-memory. Record each run: date, environment/Node, cwd/HEAD, command, fixture/hash, expected/actual, output path/hash. A failed test stays recorded; it is not rewritten into PASS. Test codes below are the proposed traceability names.

## 1. VAL-05 — D-05: design + queue-loss proof

Source acceptance criteria (CANDIDATE-02 §5 VAL-05): business store is sole truth for Task/Attempt/Accepted and approval; queue only delivers/schedules; after queue clear/delete, all unfinished work is rebuildable and accepted is not lost; queue done never creates Accepted; state/timing diagrams are reproducible; isolated-prototype assertions pass.

| Case ID | Kind | Scenario/action | Required observation / assertion |
|---|---|---|---|
| V05-DOC-01 | DOC | Ownership matrix for business task state, business status, approval, attempt history, provider call/usage, queue message, lease, source artifacts | Every concept has one named owner and allowed writers; queue is not owner of business status/accepted; no ambiguous “either store or queue” truth |
| V05-DOC-02 | DOC | Task/Attempt state machines + sequence diagrams reviewed against D-05/D-06 | Queue states absent from ProductionTask vocabulary; `queue done` cannot create AcceptedTaskResult; no direct state write from worker to Accepted; diagrams name guards/preconditions |
| V05-DOC-03 | DOC | Crash/queue-loss explanation | Design explicitly identifies queue as at-least-once and non-durable, states what is lost when queue clears and how `Reconcile()` uses only business state; explicitly rejects blanket re-enqueue of all non-terminal tasks; states missing outbox gap belongs to D-07 |
| V05-DOC-04 | DOC | Field-write/actor matrix (who may change each field) | Creator/worker/queue/acceptance roles have permitted writes; immutable markers; forbidden queue-state writes visible |
| V05-POC-01 | POC | R1 matrix fixture after queue clear: T1 `OPEN` + latest attempt `PENDING`; T2 `AWAITING_ACCEPTANCE` + `SUCCEEDED` (no accepted); T3 `ACCEPTED` + one accepted result; T4 `OPEN` + `UNKNOWN`; T5 `OPEN` + `FAILED`; T6 `OPEN` + no attempt. Enqueue hints, delete whole queue, run `Reconcile()`. | Only T1 gets `DISPATCH_HINT` (same `taskId:attemptNo`) and may be re-delivered; T2 goes to acceptance flow with no re-execution; T3 is `ALREADY_ACCEPTED` with its single result preserved; T4 is manual-reconciliation with no hint; T5 is retry-policy-required with no hint and no reuse; T6 is no-action; no task/attempt/accepted disappears and no state is synthesized from queue |
| V05-POC-02 | POC | Queue marks delivery/handler “done” (ack/done) for a task with no acceptance action | Task is not ACCEPTED; no AcceptedTaskResult exists; task/attempt statuses reflect only explicit business transitions; queue done is transport-only |
| V05-POC-03 | POC | **Sequential data-level duplicate (no concurrency):** process the same delivery/request twice for the same `(taskId, attemptNo)` in one controlled test process; also attempt to create duplicate same-key attempt records. | The uniqueness constraint rejects the duplicate `(taskId, attemptNo)`; duplicate request does not create a duplicate ProductionTask or TaskAttempt; count stays exactly one for that key. **This does not show multi-worker concurrent claim, lease/fencing, stale-worker rejection or exactly-once** (see §1.1). |
| V05-POC-04 | POC | Orphan queue hint for a nonexistent task/attempt | Handler does not create a Task or Attempt and creates no Accepted; ignored/rejected safely |
| V05-POC-05 | POC | Crash-equivalent: write business Task with `OPEN`+`PENDING` attempt then do not enqueue (or drop hint); run recovery | `Reconcile()` returns a hint for that eligible attempt without relying on an earlier queue entry; nothing lost; the same rule does not dispatch a `SUCCEEDED` awaiting-acceptance or `ACCEPTED` task |
| V05-POC-06 | POC | Restart/virtual restart: drop in-memory queue and in-memory caches; reload business store | Business task/attempt snapshots restore; completion/acceptance status survives; no queue-derived status used |
| V05-POC-07 | POC | Reject/no-accept path: a successful attempt is not accepted by QC/human | No AcceptedTaskResult; task status cannot become ACCEPTED; candidate is data, not accepted outcome |
| V05-POC-08 | POC | Business state read/write isolation: attempt to mutate a terminal attempt / reuse attemptNo | Repository rejects; previous attempt/accepted bytes unchanged; retry only through new attempt |
| V05-POC-09 | POC | Evidence of actual prototype scope: `NODE_ENV`/data path/temp dir, network flags | `MAICUT_DATA` is a fresh temp dir (or memory), no production data/Redis/provider; no accidental server start |
| V05-POC-10 | POC | **R1 positive:** simple `OPEN`+`PENDING` attempt, queue cleared. Run Reconcile twice (sequential) and compare. | Each call returns a `DISPATCH_HINT` for the same `(taskId, attemptNo)`; no new Task/Attempt is created; repeated hint does not create duplicate business object (data-level). No accepted created. |
| V05-POC-11 | POC | **R1 negative — no blanket requeue:** fixture includes `AWAITING_ACCEPTANCE`+`SUCCEEDED`, `ACCEPTED` with accepted result, `UNKNOWN`, `FAILED`, `OPEN`+`RUNNING`, `OPEN`+no attempt, and inconsistent combination (e.g. `AWAITING_ACCEPTANCE`+`PENDING`). | `Reconcile()` returns zero `DISPATCH_HINT` for every listed ineligible combination; `ACCEPTED` record preserved; `AWAITING_ACCEPTANCE` not re-executed; `UNKNOWN` stays manual; `FAILED`/CANCELED old attempts not reused; inconsistent combination returns `INCONSISTENT` and no dispatch; no state changes from the pure decision function. |
| V05-POC-12 | POC | **R1 retry/manual boundaries:** (a) FAILED attempt + explicit retry policy authorizes a new attempt; (b) FAILED without such policy; (c) UNKNOWN attempt. | (a) new attempt `attemptNo+1` created, old FAILED attempt immutable, never reused; (b) no new attempt and no hint; (c) no hint/no auto-retry, remains `UNKNOWN` awaiting D-07 manual reconciliation; no accepted created. |
| V05-DOC-05 | DOC | Explicit mapping of design proposals to D-05 and any waiver | Each candidate gap is flagged; if a design choice needs Human decision it is in `06`; no unreviewed architecture assumptions |

**VAL-05 failure triggers (must be recorded as FAIL):** design uses queue job state as business state; queue loss loses unfinished tasks/accepted; queue done makes accepted; prototype loses/duplicates accepted; tests invent acceptance without D-09 gate; production data touched.

### 1.1 R1 explicitly-not-tested concurrency boundary

Batch B (VAL-05/VAL-06) only verifies **data-level / sequential contract** properties: same `(taskId, attemptNo)` uniqueness, repeated delivery does not create a duplicate business Task, repeated request does not create a duplicate business Attempt, and uniqueness/idempotency constraints in the model/contract. It does **not** verify or claim:

- multi-worker concurrent claim correctness;
- full lease/fencing-token correctness;
- an old worker losing execution rights cannot write its result;
- full exactly-once execution guarantees.

These remain in VAL-07 and VAL-08. Do not create a PASS claim for them from V05-POC-03 or any V06 test. Any test fixture called “duplicate” in Batch B is sequential/data-level unless explicitly superseded by a later authorized batch.

## 2. VAL-06 — D-06: three-object schema and state machine

Source acceptance criteria (CANDIDATE-02 §5 VAL-06): all three objects' fields are defined and match HDR; attempt ownership answers “which failure / why accepted”; all required Accepted fields/unique/reference constraints are enforced by the tested schema; invalid schema and illegal state transitions are 100% rejected; tests pass with case IDs/count recorded.

| Case ID | Kind | Input/action | Required assertion |
|---|---|---|---|
| V06-01 | SCHEMA | Valid minimal ProductionTask (OPEN), TaskAttempt (PENDING), AcceptedTaskResult (with QC PASS), valid refs/hash | All three accept; optional fields preserved; no invented required field missing |
| V06-02 | SCHEMA | For each required field of each object, remove it | Each object rejected with a stable field-specific error; no silent default for required evidence |
| V06-03 | SCHEMA | Wrong types/enums: unknown status, non-positive attemptNo, negative priority, invalid timestamp, invalid SHA/size | Rejected; finite/≥0 checks; `schemaVersion` mismatch rejected |
| V06-04 | SCHEMA+repo | Two ProductionTasks with same `taskId`; two attempts same `(taskId,attemptNo)`; same attemptNo on different task | Global taskId unique rejected; same-task duplicate attemptNo rejected; cross-task same attemptNo is permitted (identity scoped to task). **Data-level uniqueness only — no concurrent claim test (R1-02).** |
| V06-05 | SCHEMA+repo | Attempt references missing task; accepted references missing task/attempt | Rejected; no orphan reference can be stored |
| V06-06 | SCHEMA+repo | AcceptedTaskResult missing taskId/attemptId/outputRef/hash/acceptedBy/qc or qc.status≠PASS | Rejected; all HDR required evidence fields enforced; qc not omitted |
| V06-07 | SCHEMA+repo | Accepted references attempt of a different task, a FAILED/PENDING attempt, or attempt not found | Rejected; only same-task SUCCEEDED attempt can be accepted |
| V06-08 | SCHEMA+repo | `accepted.hash` ≠ `outputRef.sha256`, empty/invalid hash | Rejected; output hash immutable/integrity constraint enforced |
| V06-09 | SCHEMA | Duplicate Accepted for same task or same attempt (unique tests); accepted creation retried | Store/index rejects duplicate or returns existing per candidate idempotent path; count remains ≤1 per task/attempt |
| V06-10 | SCHEMA | Illegal Task transitions: `ACCEPTED→OPEN`, `CANCELED→OPEN`, direct `OPEN→ACCEPTED` without acceptance guard; nonexistent `EXPIRED` enum is rejected by schema; all other non-listed transitions | Rejected by schema/pure transition checker; only the R1 four-state legal table is accepted; `EXPIRED` is not a valid TaskStatus |
| V06-11 | SCHEMA | Illegal Attempt transitions: terminal→non-terminal, `PENDING→SUCCEEDED` without RUNNING, `UNKNOWN→ACCEPTED` (not an attempt state), arbitrary field patch | Rejected; terminal attempts immutable; no `ACCEPTED` state on attempt |
| V06-12 | SCHEMA+repo | Retry after `FAILED`: create next attempt, verify attemptNo monotonic and old attempt untouched | `(taskId, attemptNo+1)` allowed only; previous attempt immutable; no overwrite |
| V06-13 | SCHEMA | Cancellation: allowed before acceptance, after acceptance invalid. Deadline condition: a passed `deadlineAt` is a derived guard/attribute, not a TaskStatus; no automatic `EXPIRED` transition; no new attempt/acceptance if an approved policy denies it. | Guarded transition per R1 candidate; `EXPIRED` is not a valid status; `deadlineAt` alone does not mutate state; accepted record not reclassified/canceled |
| V06-14 | SCHEMA | `UNKNOWN`: cannot be accepted; legal resolution only via explicit SUCCEEDED/FAILED/CANCELED path; no auto-resolution | No accepted from UNKNOWN; no blind retry represented as transition; D-07 owns reconciliation detail |
| V06-15 | SCHEMA | Mutate immutable field: taskId/goal/inputRefs/createdBy/createdAt, attempt identity, accepted fields | Rejected; revision increments only for permitted mutations; timestamps UTC |
| V06-16 | SCHEMA+repo | Attempt requires taskId; multiple attempts per task list; Accepted task/attempt association accurate; HDR fields all covered | “which failure / why accepted” trace is reachable; all HDR-mandated fields have a named field in mapping table |
| V06-17 | SCHEMA | Candidate acceptance `AWAITING_ACCEPTANCE → ACCEPTED` only when acceptedResult exists (atomic repo-level test) | No accepted flag without record; no record without task status per candidate rule; orphan inconsistent pair rejected; record immutability does not by itself permit revocation/replacement (R1-04) |
| V06-18 | SCHEMA | Cross-record uniqueness/reference tests run against in-memory repository, not only Zod | Zod-only limitation documented (cross-record constraints need store/index/transaction tests); repository makes them fail closed |
| V06-19 | SCHEMA | Case-count/ID self-check: all required cases and negative cases are actually present and runnable | Test count/case IDs recorded; missing/skipped case is not PASS |

**Validity:** any invalid object/transition accepted = FAIL. A missing required HDR field, an accepted orphan or a missing source/hash is FAIL. Passing pure schema tests does not establish D-07/D-08 execution guarantees.

## 3. VAL-14 — D-14: provider contract and fake-provider tests

Source acceptance criteria (CANDIDATE-02 §5 VAL-14): contract covers all five capabilities and unified result/usage/requestId; fake-provider tests pass; static audit shows all model calls via interface (0 bypass or each has Human-accepted migration exception); Node 20.19.5; no new AI SDK/LiteLLM; no gateway service.

| Case ID | Kind | Scenario/action | Required assertion |
|---|---|---|---|
| V14-01 | DOC | Contract review against approved five capabilities: text/tts/asr/embedding/vision | All five have request/value/error path; no sixth capability/gateway; no vendor SDK type in domain contract |
| V14-02 | CONTRACT | Fake success for each capability | Returns normalized value + normalized usage where applicable; `requestId` echoed exactly; no raw vendor object leaks into value |
| V14-03 | CONTRACT | Caller supplies distinct requestIds, one per logical call; replay with same requestId | RequestId is unique per logical call; same RequestId is not silently regenerated on lookup/retry; providerRef stays opaque/separate |
| V14-04 | CONTRACT | Fake timeout (request may have been sent) | Returns `TIMEOUT`/`maybe_sent` or `unknown`, not success; no automatic second provider attempt; caller sees unknown hold path, no accepted created |
| V14-05 | CONTRACT | Provider error categories (INVALID_REQUEST, AUTH, RATE_LIMITED, QUOTA, PROVIDER_REJECTED, TRANSIENT, CANCELED) | Each returns structured code/retryable/delivery/message; no provider-specific raw error shape; retry is a decision, not automatic |
| V14-06 | CONTRACT | Explicit retry after a proved-safe failure / provider lookup support; and a provider without lookup | Same requestId used for permitted lookup/retry; no lookup → unknown/manual, no blind retry; requestId preserved |
| V14-07 | CONTRACT | Async pending→success and pending→failed/timeout with providerRef | `pending` uses opaque providerRef; polling retains requestId; eventual result normalized; no self-acceptance; lookup absence explicit |
| V14-08 | CONTRACT | Cancellation/AbortSignal during a fake call | Returns CANCELED/structured error when provable; ambiguous call remains UNKNOWN, not success/accepted |
| V14-09 | CONTRACT | Malformed/unsupported capability request | Rejected before invoking provider; no side effect; error code INVALID_REQUEST/UNSUPPORTED; no credential read |
| V14-10 | CONTRACT | Missing usage from provider | usage is absent/`source:'unknown'`, not silently fabricated; caller can still classify result |
| V14-11 | CONTRACT | Fake provider call audit | Zero real network requests/credentials; all requests go through fake; call log records capability, requestId, request hash (no secrets) |
| V14-12 | STATIC | Search current src for direct AI calls after candidate-only phase | Inventory matches the full R1 H-B03 table in `06`: module, capability, entry path and direct-vs-wrapped disposition for each; 0 migrated now; PASS requires 0 bypass or an H-B03 exception with scope/expiry/migration owner; exception does not mean migration complete |
| V14-13 | STATIC | package.json/package-lock/remotion manifests and Node version | Node = 20.19.5; no `@ai-sdk/*`, LiteLLM, new AI SDK or gateway dependency/service installed |
| V14-14 | STATIC | Domain import boundary checks (type/source import inspection, at least grep/AST-level test) | `src/domain`/candidate domain imports no vendor module/HTTP endpoint or raw fetch; credentials not in domain types/logs |
| V14-15 | CONTRACT | Provider identity/configured status | Selection by stable providerId; unsupported/unconfigured capabilities fail structured, not silently choose another vendor |
| V14-16 | CONTRACT | Fake provider case-count/coverage self-check | All five capabilities, success/error/timeout/pending/cancel/lookup absent cases have IDs and are runnable; skipped required case ≠ PASS |

**VAL-14 failure triggers:** a capability missing, bypass unresolved without Human exception, timeout auto-retried, requestId lost, vendor shape/credential enters domain, Node changes or new AI SDK/gateway introduced, fake test actually sends network. Fake PASS is not real Provider quality/cost verification.

## 4. Acceptance/evidence matrix (CANDIDATE-02 pass criteria → tests)

| Validation | CANDIDATE-02 pass criterion (abridged) | Supporting cases | Evidence package |
|---|---|---|---|
| VAL-05 | design ownership/state/queuing boundary | V05-DOC-01..05 | design doc version + reviewer sign-off |
| VAL-05 | queue clear → rebuild; only eligible hints restored; accepted not lost | V05-POC-01,02,05,06,10,11,12 | POC log, fixture hashes, store snapshot before/after, queue empty |
| VAL-05 | queue done ≠ accepted | V05-DOC-02, V05-POC-02,04,07 | negative assertions + evidence no accepted record |
| VAL-05 | no lost/duplicated accepted in prototype | V05-POC-01,03,07,08 | counts per task/attempt, immutable record |
| VAL-06 | HDR-required fields all present | V06-01,02,16 | candidate field mapping table + schema pass output |
| VAL-06 | attempt attribution / source hash / QC / accepted evidence | V06-06,07,08,15 | rejected negative cases + accepted record fixture |
| VAL-06 | uniqueness/references enforced | V06-04,05,09,17,18 | repository test output, uniqueness assertions |
| VAL-06 | invalid schema/transitions 100% rejected | V06-02,03,10,11,13,14,15 | negative case inventory & failure count=0 |
| VAL-14 | five capabilities + unified result/usage/requestId | V14-01,02,03,10 | contract + fake contract run |
| VAL-14 | fake provider success/timeout/error/requestId/usage | V14-02,04,05,06,07,08,11,16 | fake-provider log; no-network evidence |
| VAL-14 | static: no bypass or Human-accepted exception | V14-12,14,15 | source audit inventory + exception decision |
| VAL-14 | Node 20.19.5; no AI SDK/LiteLLM/gateway | V14-13 | package hash/version record |

## 5. Proposed execution and reporting rules (only after H-06)

1. Run in the authorized isolated test-only area and temp `MAICUT_DATA`; no production service/data/credential.
2. Record each case result as `PASS`, `FAIL`, or `BLOCKED` against its stated assertion (plus overall). Never turn a failed/unrun case into PASS.
3. Count expected vs executed vs passed; preserve skipped/blocked cases and reasons. Test count/case IDs must be in the report.
4. `VAL-05` design review is signed off by Human before VAL-06 starts unless a Human waiver is recorded. `VAL-14` may run in parallel after H-06 if no shared artifacts.
5. R0 and all historical results remain unchanged; this R1 package is NOT RUN. After results, stop for ChatGPT review/Human decision; no automatic next batch.

**R1 case totals:** V05-DOC 5 + V05-POC 12 + V06 19 + V14 16 = **52 proposed cases**, all NOT RUN. This includes new/revised R1 rows near the recovery/concurrency boundary; no PASS is claimed.
