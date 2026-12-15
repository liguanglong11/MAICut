# 05 — Batch B Test Scenarios & Acceptance Matrix (R3 CANDIDATE)

> **ALL TESTS NOT RUN.** R3 candidate test design only. No test file exists from this task; no test was executed. All identifiers are candidate case IDs for later evidence. R1 baseline adds V05-POC-10..12; R2 adds V05-RJ-01..12 (rejection/retry); **R3 adds V05-RJ-13..19** (idempotent replay precedence). See `10` for R2→R3, `09` for R0→R1 and `08` for R1→R2.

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

### 1.2 R2 rejection / retry test cases (V05-RJ-01..12) — all NOT RUN

**Common setup/definitions:** sequential in-memory/temp store; Task has `candidateRejections` initially empty; no accepted result unless stated; `S` is the current SUCCEEDED attempt with no rejection unless stated. A rejection record is described in `03` §2.1; the operations are in `04` §1.2/§1.3. No concurrency claim is made (see §1.1).

| Case ID | Test target | Input state | Operation | Expected state | Acceptance criterion |
|---|---|---|---|---|---|
| V05-RJ-01 | Reject success candidate: old attempt stays immutable, explicit rejection record + Task OPEN | Task `AWAITING_ACCEPTANCE`; current attempt S=`SUCCEEDED`; no rejection for S; no accepted | `rejectCurrentCandidate(taskId, S.attemptId, actor, reason?)` | one `CandidateRejection` appended with attemptId=S, rejectedBy/rejectedAt/reason; Task `OPEN`; S's field values unchanged; accepted count 0; attempt count still 1; no new Attempt | record exists & links S; Task status OPEN; old attempt byte-unchanged; no auto attempt/accepted |
| V05-RJ-02 | Rejection without retry must not re-enter acceptance or dispatch | state after RJ-01 | run `Reconcile()` twice | `REJECTED_AWAITING_RETRY_DECISION` for S both times; no `DISPATCH_HINT`; no `AWAITING_ACCEPTANCE`; no new Attempt; accepted 0 | repeated reconciliation returns rejected-decision, never re-executes/invites acceptance |
| V05-RJ-03 | Explicit retry creates exactly one new PENDING attempt | state after RJ-01 | `retryRejectedCandidate(taskId, S.attemptId, actor)` | exactly one new attempt A2 with `attemptNo=S.attemptNo+1`, status `PENDING`, `retryOfAttemptId=S.attemptId`, `createdBy=actor`; Task stays `OPEN`; S unchanged; rejection remains; accepted 0 | one and only one new attempt; numbering +1; link correct; no change to old attempt |
| V05-RJ-04 | New pending attempt becomes the only dispatchable current attempt | state after RJ-03; queue cleared | `Reconcile()` | `DISPATCH_HINT` for A2's `(taskId, attemptNo)`; **no hint for S**; no acceptance route for S; accepted 0 | old rejected S never dispatched; exactly A2 hint |
| V05-RJ-05 | Repeated reject is idempotent | state after RJ-01 | repeat `rejectCurrentCandidate(taskId, S.attemptId, actor, …)` | returns the same rejection record; candidateRejections count remains 1; Task remains `OPEN`; revision no additional state change; no new Attempt/accepted | no duplicate rejection record; no repeated transition; stable result |
| V05-RJ-06 | Repeated retry is idempotent | state after RJ-03 | repeat `retryRejectedCandidate(taskId, S.attemptId, actor)` | returns existing A2; attempt count unchanged; no second next attemptNo; rejection count 1; Task unchanged/open | no duplicate Attempt from repeated request |
| V05-RJ-07 | Retry creation failure/interruption leaves consistent state | state after RJ-01; test store injects failure before commit of retry transaction | `retryRejectedCandidate` fails; then run `Reconcile()` | no new Attempt (attempt count still 1); Task stays `OPEN` with rejection; no `RETRYING` TaskStatus; no hint; Reconcile still `REJECTED_AWAITING_RETRY_DECISION`; no accepted | all-or-nothing; no Task-in-retry-without-Attempt state; rejection intact; later explicit retry may be attempted |
| V05-RJ-08 | New Attempt success gives an independent acceptance path | state after RJ-03; mark A2 `SUCCEEDED` (no rejection for A2) | apply R1 guard / `Reconcile()` | Task can move `OPEN→AWAITING_ACCEPTANCE` for A2; Reconcile returns AWAITING_ACCEPTANCE/A2, not rejected; S's old rejection not used; no auto accepted; D-09 gate applies | old rejection not reused; A2 independent candidate; no acceptance bypass |
| V05-RJ-09 | Old SUCCEEDED vs newer attempt: only newest is current | state after RJ-03 before A2 starts (S SUCCEEDED+rejected, A2 PENDING) | `Reconcile()` | DISPATCH_HINT for A2 only; no `AWAITING_ACCEPTANCE`/REJECTED decision from old S; no new attempt | selection strictly by highest attemptNo; old SUCCEEDED never evaluated as current |
| V05-RJ-10 | New attempt failed → retry policy required, never reuse old | after RJ-03, set A2 `FAILED` | `Reconcile()` | `RETRY_POLICY_REQUIRED` for A2; no hint; S never re-used/re-executed; no accepted; new attempt only by explicit policy (attemptNo+1) | no auto / no reuse old attempt |
| V05-RJ-11 | Invalid reject/retry operations reject without side effects | produce: reject from OPEN; reject a PENDING/non-SUCCEEDED attempt; retry without CandidateRejection; retry a non-current/non-rejected attempt | call each invalid op | each returns domain error; candidateRejections unchanged on invalid; no new Attempt; Task state unchanged; no accepted | invalid operation cannot create record/attempt/transition |
| V05-RJ-12 | Multiple rejection/retry cycles monotonic; old records persist | After RJ-08 accept-proce­dure not run; reject A2 too; retry again | reject A2 then `retryRejectedCandidate(taskId, A2.attemptId, actor)` | two CandidateRejection records (for S and A2) preserved; A3 attemptNo=A2.attemptNo+1; A3 PENDING/retryOfAttemptId=A2; old S/A2 unchanged; accepted 0 | independent records/links per cycle; attemptNo strictly increases; no reuse |

**R2 failure triggers:** rejection modifies old SUCCEEDED attempt; rejection alone creates an Attempt or changes old result; rejected old SUCCEEDED is re-dispatched or re-entered acceptance; repeated reject/retry creates duplicate record/attempt; retry failure leaves Task in a state without its new Attempt; new success is blocked by old rejection or old acceptance reused; any auto-retry; any such new state named RETRYING/REJECTED TaskStatus; any PASS claim for multi-worker concurrency/lease/fencing/exactly-once.

### 1.3 R3 idempotent-replay test cases (V05-RJ-13..19) — all NOT RUN

**Common:** sequential in-memory/temp store; operation-scoped keys (`reject`: taskId+attemptId; `retry`: taskId+retryOfAttemptId); `r0` is the request's original expectedRevision before the successful first call. Tests assert read-only replay (no writes/hints), not concurrency. `expectedRevision` is a precondition and is excluded from the replay fingerprint per `04` §1.2.1.

| Case ID | Test target | Input state | Operation | Expected state | Acceptance criterion |
|---|---|---|---|---|---|
| V05-RJ-13 | Reject replay after state change returns original CandidateRejection | successful `rejectCurrentCandidate` for S; Task now OPEN and its revision/state no longer matches the original precondition (record original `r0`) | replay identical reject request (same taskId, S.attemptId, rejectedBy actor, reason) with original `expectedRevision=r0` | returns the exact original CandidateRejection (same rejectionId/fields), `created:false`; CandidateRejection count still 1; Task remains OPEN; no new Attempt; no accepted | replay is not rejected because Task is no longer AWAITING_ACCEPTANCE or expectedRevision is stale; result identity equals original |
| V05-RJ-14 | Retry replay after old attempt no longer current returns original TaskAttempt | successful reject + successful retry (A2 created), then A2 has SUCCEEDED (Task no longer at retry pre-state; original retry revision `r0` stale) | replay identical retry request (same taskId, retryOfAttemptId=S.attemptId, createdBy actor) with `expectedRevision=r0` | returns exact original A2 (same attemptId/attemptNo/fields), `created:false`; no new Attempt; no new CandidateRejection; Task/Attempt state unchanged by replay | no new attempt even though S is no longer current/latest and revision moved; replay returns the original TaskAttempt |
| V05-RJ-15 | Replays never duplicate CandidateRejection | state after RJ-01; count=1 | call identical reject request 3 times (same key/fields; original expectedRevision r0) | CandidateRejection count remains 1; same rejectionId; no repeated Task transition; Task.revision after first replay unchanged by subsequent replays; no new Attempt | one record total; no duplicate and no state change on replay |
| V05-RJ-16 | Replays never duplicate TaskAttempt | state after RJ-03 with one retry attempt A2; attempt count=2 | call identical retry request 3 times (same key/fields; original expectedRevision) | attempt count remains 2; the only retry attempt is A2; attemptNo sequence remains S+1; no new record/attempt; state unchanged | repeated replay cannot create a second new TaskAttempt |
| V05-RJ-17 | Same idempotency key with conflicting request fields → explicit conflict, no overwrite | existing successful reject S (record R1) and retry S→A2 (record attempt A2); establish `r0` | (a) reject with same key but a different rejectedBy actor or different reason; (b) retry with same key but a different createdBy actor | each returns `IDEMPOTENCY_CONFLICT`; original CandidateRejection R1 / TaskAttempt A2 unchanged; record/attempt counts unchanged; Task state/revision unchanged; no queue hint | conflict is explicit and non-destructive; conflicting request does not overwrite original result |
| V05-RJ-18 | Normal first operation is still protected by expectedRevision and business preconditions | no existing reject result for S (Task AWAITING_ACCEPTANCE); stale expectedRevision variant; then a separate no-result invalid-state variant | first call with stale `expectedRevision`; (separate) fresh key for an attempt with invalid business preconditions; then correct call | guard failures return STALE_REVISION / relevant domain error; no CandidateRejection/attempt created; no state change; correct-revision, valid-state first call succeeds once | idempotency priority does not bypass (or weaken) normal first-request guards; no-result failure writes nothing |
| V05-RJ-19 | Idempotency lookup/write is one atomic transaction with a write-time re-check | initial lookup finds no result for a valid reject/retry request; simulate a serialized second operation committing the same key before this request's write (no multi-worker claim) | transaction re-reads/re-checks the key at write time | re-check sees the existing result: if fingerprint matches return it (created:false), else `IDEMPOTENCY_CONFLICT`; never insert a second record/attempt or partially change state; failure before commit leaves none of the write | lookup/condition-check/write atomicity is tested at data-contract level (simulated interleaving), no duplicate/partial state; not a concurrency-proof claim |

**R3 failure triggers:** an existing consistent replay is rejected because Task moved from AWAITING_ACCEPTANCE to OPEN or expectedRevision is stale; retry replay is rejected because old attempt is no longer current; replay writes/timestamps/revision/record/Attempt/hint again; same-key field conflict overwrites original or gets silently treated as success; a no-result invalid first request writes anything; a write-time race creates a duplicate or partial state. All R1/R2 boundaries (no multi-worker/lease/fencing/exactly-once proof) remain.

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
| VAL-05 | queue clear → rebuild; only eligible hints restored; accepted not lost | V05-POC-01,02,05,06,10,11,12; V05-RJ-01..19 | POC log, fixture hashes, store snapshot before/after, queue empty |
| VAL-05 | R2 rejection preserves old SUCCEEDED; rejection ≠ retry; explicit retry = new PENDING attempt; no rejected re-entry | V05-RJ-01..12 | rejection records + attempt snapshots + Reconcile decisions |
| VAL-05 | R3 idempotent replay: lookup precedes state/revision guards; consistent replay returns original; conflict does not overwrite; no duplicate/partial write | V05-RJ-13..19 | idempotency-key lookup log, replay result equality, counts, conflict output, transaction re-check |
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

**R1 baseline case totals:** V05-DOC 5 + V05-POC 12 + V06 19 + V14 16 = **52 proposed cases**. **R2 adds V05-RJ-01..12 (12 new cases)**; **R3 adds V05-RJ-13..19 (7 new cases)** → **71 proposed cases**, all NOT RUN; no PASS is claimed.
