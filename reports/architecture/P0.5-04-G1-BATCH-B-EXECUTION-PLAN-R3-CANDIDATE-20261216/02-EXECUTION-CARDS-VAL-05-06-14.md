# 02 — VAL-05 / VAL-06 / VAL-14 Execution Cards (R3 CANDIDATE)

> **R3 CANDIDATE design and execution proposal. NOT EXECUTED. No card below is a validation result.** R1/R2 changes retained; R3 adds only the idempotent-replay precedence constraint (see `10-R2-R3-REVISION-REPORT.md`; R1→R2 in `08`; R0→R1 history in `09`).

These cards restate the accepted CANDIDATE-02 requirements without weakening them, add a reviewable execution sequence, and identify the limit of what Batch B may test. Where this candidate adds a field name, status vocabulary or interface detail, that detail is **proposed for review**, not part of an approved schema.

| Card | Decision | Validation type | Batch | Current status |
|---|---|---|---|---|
| G1-VAL-05 | D-05 | DOC/DESIGN + POC（test-only，需授权） | B | NOT RUN |
| G1-VAL-06 | D-06 | DOC/SCHEMA + TEST（test-only） | B | NOT RUN |
| G1-VAL-14 | D-14 | DOC/CONTRACT + TEST（fake provider） | B | NOT RUN |

**Common prerequisites:** accepted CANDIDATE-02 + formal HDR; A-R completed or Human waiver; **H-06 Batch B authorization**; read-only baseline confirmation; test-only namespace and temp-data isolation. None of these are granted by this document.

**Common evidence rule:** for each command/test record date/time (Asia/Shanghai), environment/Node version, cwd/HEAD, command, input fixture hashes, expected vs actual, output path/hash, and any failure. Never print API keys/cookies. All fixtures synthetic.

---

## G1-VAL-05 — D-05 — 业务状态与任务执行框架分离

### Source requirements (CANDIDATE-02 §5, lines ~334–354)

- **Purpose:** verify that MAICUT business storage owns ProductionTask / TaskAttempt / AcceptedTaskResult business state, approval and formal result; the queue is only delivery/scheduling/execution; **queue done ≠ Accepted**; the boundary is explicit and can be supported by queue-loss/fault injection.
- **Validation type and preconditions:** DOC/DESIGN + POC. Preconditions: formal HDR D-05; current `src/server/store.ts`, `src/server/http.ts`, `src/batch/watcher.ts` status/recovery behavior; D-06 object model does not yet exist (**planned VAL-05 → VAL-06 order**); prototype requires separate authorization.
- **Methods:** design review first (no production code): state machines, sequence diagrams, field ownership and invariants; decide queue vs business store for each state. After authorization: isolated test-only prototype with business state in temp store and stub/`ioredis-mock` queue; delete/clear queue then run the explicit `Reconcile()` decision contract in `04` §1.3. Reconcile **only** re-emits a delivery hint for an `OPEN` task whose current attempt is `PENDING`; `AWAITING_ACCEPTANCE`+`SUCCEEDED`, `ACCEPTED`, `UNKNOWN` and `FAILED` are **not** blindly requeued. Inject scheduling/enqueue/completion faults; confirm accepted only from business store.
- **Pass criteria:** design clearly states business store is sole source of truth (Task/Attempt/Accepted + approval state); queue is delivery/scheduling only; after clearing/deleting queue all unfinished tasks can be rebuilt from business store and accepted are not lost; queue done never creates Accepted; state/timing diagrams have reproducible entry/precondition; all isolated-prototype assertions pass. **R1 interpretation:** “rebuild unfinished work” means restoration of the eligible delivery hint (OPEN + PENDING attempt) from business state — not re-execution of `SUCCEEDED`/awaiting-acceptance, `UNKNOWN` or `ACCEPTED` work; see the R1 state-combination table in `04` §1.3 and the added positive/negative tests in `05`.
- **Fail criteria:** design treats queue job state as business state; queue loss cannot rebuild; accepted is substituted by queue state; prototype loses tasks or duplicates accepted.
- **Human acceptance required:** yes — Human design review/boundary sign-off. **Extra authorization:** yes for test-only prototype/test code.
- **R1 concurrency boundary:** Batch B checks only same `(taskId, attemptNo)` uniqueness, repeated delivery does not create duplicate business Task/Attempt, and data/contract-level idempotency. It does **not** prove multi-worker concurrent-claim correctness, lease/fencing, stale-worker write rejection or full exactly-once guarantees; those are VAL-07/VAL-08. See `05` §1.1.
- **Not covered here:** real queue durability/outbox/lease (D-07/D-08) or production migration.

### Current read-only baseline (observed for this plan)

- `src/server/store.ts` line 28 `Entry` holds `id/version/doc/updatedAt/name`; document/history storage (`data/docs`, `data/history`) is not a task store. No Task/Attempt/Accepted in `src/`.
- `src/server/render.ts` lines 21–36: `RenderJob` has `id`, `docId`, `version`, `status: queued|rendering|done|failed|canceled`, `progress/stages/output/error/timestamps/priority`, no attempt; line 38: in-memory `Map`; line 40: in-memory `queue`; line 62: `job_${++seq}`; on restart the map/queue/seq are lost. Docs are copied to `build/jobs/<id>.json`; render output goes to `build/jobs/<id>.mp4`.
- `src/batch/watcher.ts` (`syncBatch`, lines ~6–24) only copies `getJob(jobId)` status/output/error into persisted `BatchItem`; a missing memory job is skipped. `src/batch/store.ts` persists `BatchManifest`/`BatchItem`; there is no attempt/audit/rebuild record.
- `src/enhance/jobs.ts` `EnhanceJob` would include `status`, counts/results, timestamps; `src/enhance/queue.ts` combines job store (`data/enhance-jobs` File or Redis keys `maicut:enhance:*`) with queue `xadd` stream / claim / heartbeat / ack. The queue done and business job status are structurally entwined; no `AcceptedTaskResult`.
- There is no `ProductionTask`, `TaskAttempt`, `AcceptedTaskResult`, outbox, fencing or requestId in `src/`. This is expected for a NOT RUN Batch B, not a result.

### Planned B1 work (design only)

1. **Ownership matrix**: for every concept (business task intent, attempt/execution, queue message, lease, provider call metadata, output artifact, QC result, approval, accepted result), name the authoritative owner, allowed writers and permitted copies. Proposed owners: business store → `ProductionTask`, `TaskAttempt`, `AcceptedTaskResult`; queue → delivery message only. Legacy `RenderJob`/`EnhanceJob` are current execution systems, not source-of-truth definitions for the new domain.
2. **State machines**: task business states and attempt execution states; cross-object guards for acceptance (future D-09); explicitly show `queue.done` is never a task state or acceptance. See `03`.
3. **Sequence diagrams**: create task → persist business record → emit delivery hint → worker starts an attempt → execution result recorded → optional QC/acceptance later. Additional: queue deletion after task create; worker lost after claim; duplicate delivery; completion write-back before/after queue ack.
4. **Field ownership/immutability**: what can be modified and by whom; candidate object rules in `03`; repository/queue contracts in `04`.
5. **Queue-loss/recovery invariants**: unfinished tasks/attempts survive; accepted results survive; no reliance on queue for final state; orphan queue message cannot create domain facts; queue status never determines acceptance.
6. **Interface & invariant contract:** business store operations, dispatch hint, worker result write-back, reconciliation trigger (no specific database or queue technology chosen).
7. **Review checklist**: conflict list against HDR D-05 (none may change without Human). The six DOC conflicts and existing legacy behavior are recorded gaps, not silently repaired.

**R2 addition (VAL-05):** include the rejection→retry lifecycle: after human rejection, the SUCCEEDED Attempt is immutable; append CandidateRejection; Task returns OPEN with no new Attempt; a separate explicit retry creates `attemptNo+1` PENDING; Reconcile must not re-enter acceptance for the rejected attempt and only current (highest attemptNo) is evaluated. `05` §1.2 lists the 12 new V05-RJ cases. This is still design/test-only and does not add a TaskStatus.

**R3 addition (VAL-05):** for both rejection and retry, lookup by operation-scoped idempotency key and return the original result for a matching replay **before** state/current-attempt/`expectedRevision` guards; same-key field conflict is `IDEMPOTENCY_CONFLICT`; only a no-result request checks guards and writes atomically. `05` §1.3 lists V05-RJ-13..19. No other R2 content changes.

### Planned B1 test-only prototype (only after H-06 + separate authorization)

- **Test-only environment:** approved new directory (proposal: `research/g1-batch-b/`, not created), temp `MAICUT_DATA`, memory/in-memory JSON store and stub queue or existing `ioredis-mock`; synthetic task/attempt fixtures. No production Redis/DB/data, no real services, no Provider.
- **Core demonstration:** put business state + dispatch intent in store; clear/delete/recreate the queue; run the `Reconcile()` matrix over Task+latest Attempt: only OPEN+PENDING regains a delivery hint; SUCCEEDED/awaiting acceptance goes to acceptance flow without re-execution; ACCEPTED is retained without any hint; UNKNOWN is manual-reconciliation only; FAILED needs an explicit retry-policy-created new attempt (never reuses old). Then check queue state is never truth and test positive and negative cases in `05`.
- **Output boundary:** a POC report plus test logs; not production code and not an implementation of outbox/lease/fencing (those stay D-07/D-08).

### Acceptance trace

Test IDs `V05-DOC-*` / `V05-POC-*` / `V05-RJ-*` in `05`. Mandatory: V05-DOC-01..05, V05-POC-01..12, R2 V05-RJ-01..12, and R3 V05-RJ-13..19 (plus any waiver-approved variant). Do not mark PASS if a required test was not executed; if any fail criterion occurs, report FAIL and preserve evidence. A design review sign-off is required by Human (D-05 card) before VAL-06.

---

## G1-VAL-06 — D-06 — ProductionTask / TaskAttempt / AcceptedTaskResult 领域模型

### Source requirements (CANDIDATE-02 §5, lines ~355–375)

- **Purpose:** verify the three-object model's identity, ownership, minimal fields and state machine can be expressed as executable schema/unit tests and rejects illegal objects/transitions.
- **Preconditions:** D-05 design review passed **or Human-accepted waiver**; formal HDR D-06; may reference existing `src/schema/document.ts` Zod style but **do not change it**; schema/prototype requires separate authorization.
- **Methods:** isolated prototype with three Zod/TS types and state machines — ProductionTask (`id`, objective, input refs, status, creator, priority); TaskAttempt (`taskId+attemptNo`, worker, lease, start/end, error, rendererVersion, cost, outputRef); AcceptedTaskResult (`taskId`, `attemptId`, `outputRef`, hash, acceptedAt/By, QC result). Vitest valid/invalid cases, missing fields, duplicate attemptNo, illegal transitions, Accepted referencing nonexistent attempt etc.; in-memory/temp store.
- **Pass criteria:** all three objects' fields defined and match HDR; attempt ownership answers “which failure / why accepted”; all required Accepted fields/unique/reference constraints enforced in tested schema; invalid schema and illegal state transitions 100% rejected; all unit tests pass (case IDs and counts recorded).
- **Fail criteria:** missing fields; unable to distinguish attempt; accepted without source/hash; illegal state can still be written; schema cannot reject object lacking required evidence.
- **Human acceptance required:** yes — schema/design review. **Extra authorization:** yes — test-only schema/prototype.
- **Not covered here:** runtime enforcement in production; D-07..10 reliability; D-20 record; migration of old data.

### Planned design artifact & candidate model

The detailed candidate types, constraints, state machines and invariants are in `03`; the contract draft is in `04`. Headline candidate proposal (all non-normative until Human review):

- `ProductionTask`: immutable identity/goal/input refs/creator; mutable guarded `status`/priority/revision; **R1 recommended candidate states `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED`** (R0’s `EXPIRED` removed as a redundant state — time/expiry is a guard/attribute, not a lifecycle state); no `FAILED` task state (attempt failure stays in the attempt); `UNKNOWN` remains attempt-level only.
- `TaskAttempt`: `(taskId, attemptNo)` unique/monotonic; statuses `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN`; attempts immutable after terminal; retry = new attempt; no `ACCEPTED` state on an attempt.
- `AcceptedTaskResult`: immutable record, unique by `resultId`, `taskId` (at most one accepted per task), `attemptId` (one accepted per attempt); references only a SUCCEEDED attempt of the same task and a received/verified output+hash; has QC snapshot, acceptedAt/By. Creation is a **D-09** gate outcome; VAL-06 only validates its schema/uniqueness, not a full acceptance workflow.
- Candidate fields beyond the HDR mandatory list use `schemaVersion`, `revision`, `createdAt/updatedAt`, `resultId`, `attemptId`, structured error/usage/cost references. They are proposals to review, not changes to HDR duties.

### Planned B2 work (after B1 sign-off/waiver)

1. Write **candidate** TypeScript types and Zod schemas in the isolated test-only area (no `src/` changes; reuse local zod).
2. Pure transition-check functions for valid/invalid transitions; clear separation between `Task`, `Attempt`, `Accepted` transitions (no implicit status copy from queue/job state).
3. Tests for valid/invalid objects, missing fields, wrong types, id and reference constraints, duplicate `(taskId, attemptNo)`, illegal transitions, terminal immutability, acceptance uniqueness/attribution; cross-record uniqueness via the reference in-memory repository, not only Zod.
4. Record case IDs, counts, input hashes, command, version and any accepted waiver; preserve failure logs.

### Acceptance trace

`V06-*` cases in `05`. The schema's field list must cover every HDR-required concept; where not approved, mark field candidate. **R1 boundary:** VAL-06 validates `acceptedBy` field shape/type/reference constraints; the list of authorized accepting roles is a VAL-09/D-09 question and does not block VAL-06. Required Human review after tests; no production schema/migration is created. A FAIL is reported per candidate criterion; unresolved design gaps are `BLOCKED` with the precise missing decision/evidence.

---

## G1-VAL-14 — D-14 — Provider 入口合同与 Node 基线

### Source requirements (CANDIDATE-02 §5, lines ~376–396)

- **Purpose:** verify a MAICUT-owned provider interface (text/tts/asr/embedding/vision) can be the entry for all model calls; keep Node 20.19.5; no AI SDK 7 or LiteLLM gateway.
- **Preconditions:** formal HDR D-14; current package.json/Node (20.19.5); read-only references `src/tts/qwen.ts`, `src/asr/realtime.ts`; interface/prototype requires separate authorization.
- **Methods:** (1) one-page contract by capability, async, signal/timeout, unified result/usage/requestId/error, business does not depend on vendor SDK; (2) isolated fake-provider prototype and one minimal call path with contract tests (success/timeout/error/requestId/usage); (3) static check package/lock: no Vercel AI SDK 7, LiteLLM gateway, Node upgrade; (4) audit key existing call sites (e.g. `src/tts/qwen.ts`, `src/asr/realtime.ts`) for direct fetch bypass as baseline facts.
- **Pass criteria:** contract covers all five capabilities and unified result/usage/requestId; fake-provider tests pass; static audit shows all model calls via interface (**0 bypass, or each bypass has a Human-accepted migration exception**); Node remains 20.19.5; no new AI SDK/LiteLLM; no gateway service. **R1:** an exception must name its complete enumerated scope, expiry and migration owner (H-B03); accepting an exception never means migration is complete and never changes D-14.
- **Fail criteria:** interface cannot cover a capability; direct calls bypass; requires Node upgrade; new gateway/SDK; fake error/timeout contract not valid.
- **Human acceptance required:** yes — interface/boundary design review. **Extra authorization:** yes — test-only interface + fake.
- **Must not:** use real Provider/API key; commit a real DashScope adapter in Batch B; change production code or Node; install dependencies.

### Current read-only baseline (observed for this plan)

- Current API calls are direct and provider-specific, not behind one MAICUT interface. Six files contain a local `apiKey()` wrapper (chat, compliance, ASR, TTS, translate, embed); `image-to-video` uses the `videoretalkApiKey()` helper, and `videoRetalk` has its own auth helper. Direct endpoints are DashScope URLs/WS.
- Existing capability examples: text = `src/chat/llm.ts` (llmIntent), `src/compliance/adjudicate.ts`, `src/text/translate.ts`; tts = `src/tts/qwen.ts` (`synthesize`); asr = `src/asr/realtime.ts` (`transcribePcm`, `alignWords`, `transcribeLongAudio`); embedding = `src/assets/embed.ts` (`embed`); vision/async media = `src/ai/image-to-video.ts` (`imageToMotion`), `src/ai/videoretalk.ts` (video-retalk provider), `src/ai/lipsync.ts` (lipsync-specific `LipSyncProvider` contract with `create/poll` and injectable deps).
- `src/ai/lipsync.ts:43–56` already has a narrow provider task/poll interface and injectable dependencies — a useful **design reference** for fake injection, but it is not the five-capability contract.
- Timeouts/retries are ad hoc: per-call `AbortSignal.timeout` / manual poll loops (e.g. image-to-video 5s poll up to 10min; TTS AbortController 60s; ASR timeout based on audio length). No unified `requestId`, `usage` or normalized error model found in `src/` (only provider-specific `usage` reads in TTS/video). No `@ai-sdk/*`, LiteLLM or other AI SDK/gateway in `package.json`/lock; Node v20.19.5.
- Thus, for VAL-14: contract/fake can be proposed now; actual production migration is not performed. The current direct call sites are expected baseline findings, not a new VAL-14 failure before authorization.

### Planned B3 work (after H-06; can parallel VAL-05/06)

1. Publish candidate contract in `04`: 5 capabilities, minimal request/response, normalized `requestId`, `usage`, `error`, timeout/signal, no vendor types.
2. Write fake-provider contract tests in isolation for success, provider error, timeout/no auto retry, cancel, usage, requestId echo, unsupported capability; fake logs call order and ids. No real network.
3. Static inventory: enumerate every current call point by module, capability, call path and whether already interface-wrapped vs direct — see the R1 call-site inventory in `06` H-B03. Verify no new SDK/gateway and Node 20.19.5. Do **not** migrate code in Batch B.
4. Record the legacy migration exception only if Human accepts it with scope, expiry and migration owner (H-B03; full inventory in `06`). Do not call a contract test a production migration verification or claim the unified interface migration is complete.

### Acceptance trace / constraint

`V14-*` cases in `05`. The pass criterion “all calls via interface (0 bypass or Human-accepted exception)” can only be claimed after the bypass inventory is accepted and recorded; without an exception/implementation, VAL-14 remains BLOCKED rather than being marked PASS. A fake-provider PASS is **not** a real Provider/quality/cost validation; VAL-16/20 and production migration are separate.

---

## Card exit rule

For each card, status may be PASS / FAIL / BLOCKED per CANDIDATE-02; **NOT RUN** is the current state. A candidate plan, a docs review, or a successful test-only prototype does not earn Human acceptance. After Batch B results, stop and await ChatGPT review + Human decision. No automatic next batch.
