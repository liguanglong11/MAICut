# 02 — G1-VAL-07 / D-07 — Outbox / Idempotency / requestId Reconciliation Plan (R2 CANDIDATE)

**R2 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~397–416; unchanged)

- **Validation ID / decision:** G1-VAL-07 / D-07 — Outbox/Inbox、幂等与外部 API 超时对账.
- **Validation type:** **POC + TEST**.
- **Purpose (original):** “验证业务写与入队之间有 outbox、同一 taskId:attemptNo 幂等、外部调用 requestId 对账；且 Provider 不支持查询或幂等时标记状态未知并交人工处理，不盲目重试。”
- **Preconditions (original):** VAL-06 三对象模型/状态机已通过（至少 test-only prototype）；fake Provider 可用；临时 store/queue；VAL-14 若已完成则用其接口，否则用本地 stub。
- **Method (original):** 隔离 prototype 做故障注入：① business 写成功、入队前 crash → 恢复后 outbox 只产生 1 次入队；② 重复投递同一 taskId:attemptNo → 只 1 个 attempt/1 次副作用；③ worker 完成但写回前 crash → 重启后不重复 accepted；④ Provider 调用 timeout：带 requestId 先查/对账；fake Provider 支持查询→按结果处理，不支持查询或幂等→标记 unknown 并交人工。用 fake clock/受控 Future 控时序，记录每个 attempt 的幂等键与 requestId。
- **Pass criteria (original, preserved):** 任一注入路径后：同一 taskId:attemptNo 只有 1 个有效 attempt，副作用/渲染调用至多 1 次；最终最多 1 个 AcceptedTaskResult（且须具备后续 D-09 的有效人工 acceptance）；outbox 在 crash 后重放可恢复且不丢任务；timeout 不自动重试而是先查 requestId；无查询能力时状态显式 unknown 并等待人工；每个 attempt 记录幂等键与 requestId（可查证）。
- **Fail triggers (original, preserved):** 任一重复 accepted/重复副作用；写后入队前 crash 丢任务；timeout 直接重试；duplicate 被静默接受；unknown 被当成功或漏记；attempt 无幂等键/requestId。
- **Human acceptance of result:** No — technical result review. **Extra authorization:** yes — isolated test-only prototype/fault-injection harness requires batch authorization.
- **Known original risks (retained):** Redis 与业务存储无原子事务；外部 API 的状态未知窗口；重复生成成本.

This card cannot be weakened. Original full card remains authoritative if shorthand differs.

## 2. Scope, candidate contract and evidence record

The exercise uses accepted Batch B/R3 Task/Attempt/Accepted (VAL-06 PASS, 19/19, Human accepted 2026-12-16) plus **test-only** outbox and call-evidence contracts. Candidate shapes below are for validation review, not approved production schema:

- **Outbox record:** unique `dedupeKey = taskId + ':' + attemptNo`, payload only `{taskId, attemptNo}`, persisted `createdAt`, delivery metadata scheduling-only. Business-write state and outbox row commit in one reference-store transaction. Queue is at-least-once and not truth; only outbox is durable scheduling source.
- **Attempt idempotency key:** `taskId:attemptNo`, derived, unique per task attempt. Duplicate delivery/replay never creates a second attempt/second logical side effect. Later retry uses a new `attemptNo`.
- **Provider request identity:** a caller-generated `requestId` identifies one **logical provider call**. Lookup always uses the original requestId for that logical call. A timeout does not silently generate a new requestId. A different new logical call gets a different requestId.
- **Acceptance boundary:** D-07 may at most demonstrate at-most-one AcceptedTaskResult and enforce the gate; actual accepted creation requires valid D-09 human acceptance. D-07 does not grant acceptance authority.

### 2.1 R1-01 — provider capabilities are two independent booleans

- `lookupSupported`: provider can report disposition for a previous request given its original requestId.
- `requestIdempotent`: provider contract guarantees that repeating the same request with the same requestId has at most one external effect and does not cause a duplicate side effect.
- **These are different capabilities. Neither implies the other.** Capability declarations must be recorded separately. We do not assume idempotency equals safe retry or equals lookup.
- D-07's original text says “若 Provider 不支持查询或幂等，则标记状态未知并交由人工处理” and “timeout 后先查询/按 requestId 对账再决定是否重试；不盲目重发”. It does **not** spell out all 2×2 combinations and all lookup responses. **H-C01** below asks Human to clarify. Until answered, R1 uses only the fail-closed candidate reading below — it is a proposed plan/test rule, not a change to D-07.

#### R1 capability-combination matrix (candidate fail-closed reading, pending H-C01)

For an **uncertain/timeout call**, the attempt is recorded `UNKNOWN`; no automatic retry occurs in any combination. Duplicate effects/side effects are forbidden in every row.

| lookupSupported | requestIdempotent | Lookup allowed? | Retry allowed? | requestId rule | Required state / manual |
|---|---|---|---|---|---|
| ✓ | ✓ | **yes**, using original requestId | **No automatic retry.** Only after lookup returns definite `found-failure` may an explicit D-08 retry policy consider a new attempt; idempotency is not by itself retry permission. Exact retry-capability question = H-C01 | lookup and any permitted reconciliation/retry of the same logical call reuse original requestId; no silent new id | UNKNOWN until lookup resolves; unresolved/in-progress/ambiguous → manual; found-success→success, found-failure→definite failure (see §2.2) |
| ✓ | ✗ | **yes**, original requestId | no automatic; after definite found-failure only explicit retry policy; no assumption of no-duplicate retry without idempotency (H-C01) | same as above | UNKNOWN until lookup; unresolved/in-progress/ambiguous → manual |
| ✗ | ✓ | **no lookup** | no automatic; idempotency does not by itself authorize a retry; cannot infer prior outcome; H-C01 | original requestId kept for evidence; no new one | **UNKNOWN/manual** required; do not retry based on idempotency alone |
| ✗ | ✗ | no | no | original requestId kept for evidence | **UNKNOWN/manual** required |

No capability combination permits blind retry, a new requestId to mask a timeout, or accepted result creation. For non-timeout, definitive validation/provider errors the normal D-08 classification/policy applies; this table is about ambiguous postsend outcomes. `requestId` used for lookup/reconciliation/retry of the same logical call is always the original; **H-C01** asks whether D-07 intends any permitted retry to remain the same logical call for requestId purposes (D-14's accepted rule says same requestId for permitted lookup/retry).

#### 2.2 Lookup results — required state/reconciliation handling (candidate unless noted)

| Lookup result for original requestId | Candidate state handling | Retry? | Accepted? |
|---|---|---|---|
| `found-success` | reconcile to SUCCEEDED/candidate result using the returned result evidence; no new provider invocation | no | still 0 until valid D-09 human acceptance |
| `found-failure` | record a definite failure (not UNKNOWN); proceed by normal/ D-08 classification | no automatic; explicit policy may consider a new attempt | no |
| `in-progress` | keep attempt in unresolved/UNKNOWN hold; do not turn into success/failure; may query again with same requestId | no | no |
| `not-found` | D-07 does **not** uniquely say whether no record proves no side effect. R1 fail-closed candidate: remains UNKNOWN/manual, no auto retry; **H-C01** asks for a rule | no (pending H-C01) | no |
| `ambiguous` / lookup error | UNKNOWN/manual; record the lookup outcome; no successful/failed assumption and no auto retry | no | no |

**H-C01 — Human clarification requested (D-07; UNRESOLVED).** Please confirm or decide: (1) does “Provider 不支持查询或幂等” mean missing **either** capability → UNKNOWN/manual, or missing **both**, or capability-specific rules? (2) Is a retry allowed after lookup returns `found-failure` when idempotency is absent? when present? (3) May a `lookupSupported=false,requestIdempotent=true` provider ever be retried after timeout without lookup, or must it stay UNKNOWN/manual? (4) Is `not-found` proof of no side effect, or ambiguous/manual? (5) For `in-progress`, may a retry ever be allowed before resolution? R1's default is fail-closed (no automatic retry; unknown/manual) and will be revised only by an explicit Human decision. **Do not treat the candidate matrix as an accepted D-07 change.**

### 2.3 R1-02 — GAP-07-01 response: `AttemptCallEvidence` (append-only, test-only)

The accepted Batch B TaskAttempt has no requestId/provider-call evidence field (R3 03 says D-07 supplies those semantics). R1 proposes (not approved, no production TaskAttempt field change) an **append-only test-only evidence record**:

| Field | Required | Rule |
|---|---:|---|
| `evidenceId` | yes | unique immutable observation id; append-only chain per logical call |
| `taskId` | yes | binds to the task; must match attempt |
| `attemptId` | yes | binds to exactly one attempt |
| `logicalCallId` | yes | stable id for one logical provider call within this attempt; unique (one attempt may have multiple calls) |
| `capability` | yes | one of the five D-14 capabilities (`text/tts/asr/embedding/vision`) |
| `requestId` | yes | unique per logical call; all lookup/reconciliation rows of that call use the original requestId |
| `attemptIdempotencyKey` | yes | D-07 attempt-level execution key, exactly `taskId:attemptNo`; shared by all logical calls of that Attempt; **not** a Provider call-level dedupe key |
| `callStatus` | yes | candidate observable status (e.g. pending/unknown/succeeded/failed/canceled); no `accepted` status |
| `reconciliationResult` | yes | `not_queried`, `found_success`, `found_failure`, `in_progress`, `not_found`, `ambiguous`, etc.; coherent with callStatus |
| `providerRef`/`resultEvidence` | conditional | opaque providerRef and normalized outcome/usage/artifact reference; no raw credential/vendor payload |
| `recordedAt` | yes | UTC RFC3339 timestamp |
| `source` | yes | observer: caller/call-result, provider lookup, reconciliation, manual; append chain references previous evidenceId |

**Multiplicity and identity rules (R1 candidate):**

- **An Attempt may have zero, one or multiple logical Provider calls.** No assumption that an attempt is exactly one call. Multiple calls must each have a unique `logicalCallId` and unique `requestId`; they share the attempt-level **`attemptIdempotencyKey = taskId:attemptNo`** (D-07 semantics unchanged). This is not a Provider call-level idempotency key; no such key is defined by D-07 (GAP-07-02).
- Per-logical-call `requestId` is unique: distinct calls never share one; lookups/reconciliation for a call must use the original requestId; timeout never silently generates a new requestId. A new explicit logical call (if later authorized) needs a new requestId.
- Evidence is immutable: update/delete is rejected. A later lookup/reconciliation appends a new record linked to the original `logicalCallId` (and previous evidenceId), never rewrites an earlier result.
- Query/verify: evidenceByAttempt(attemptId) returns a complete ordered chain for every logical call; evidenceByRequestId(requestId) maps to at most one logicalCallId; evidenceByLogicalCall(logicalCallId) returns the append chain. Every provider invocation count derived from the fake provider call log must have matching evidence; a missing/duplicate/conflicting record or wrong key/attempt/task/capability fails the case. Missing evidence cannot be claimed PASS.
- Evidence lives only in the test-only archive/harness. No production TaskAttempt field or schema is added; no new accepted object is proposed by this evidence record.

If the reviewed equivalent cannot satisfy “每个 attempt 记录幂等键与 requestId（可查证）”, mark **GAP-07-01 / BLOCKED**; never drop the criterion. R1's candidate response is not approval.

### 2.4 R2-01 — identity layers: attempt key, logical call, Provider-call key, requestId

**Scope:** R1 conflated the D-07 attempt-level idempotency key with a generic evidence field named `idempotencyKey`. R2 separates these layers. No D-07 accepted meaning is changed; no production field/interface is added.

| Layer / operation | Identity | Release rule / boundary |
|---|---|---|
| 1. Attempt execution idempotency key | **`taskId:attemptNo`** (D-07 accepted, unchanged) | Dedupes replay/duplicate delivery at **Attempt** level. One Attempt = one `attemptNo`; it is **not** an external Provider dedupe key and must not be sent to several distinct Provider calls as a shared Provider idempotency key. |
| 2. Provider logical call identity | **`logicalCallId`** (test-only candidate) | One Attempt may have zero, one or multiple logical Provider calls. Each call has a stable `logicalCallId`, unique within the Attempt; all call evidence links to the same `taskId` and `attemptId`. |
| 3. Provider call-level idempotency key (if applicable) | **NOT DEFINED by D-07 — GAP-07-02, no formal rule invented** | R2 defines no required Provider-call-level key. If a Provider contract has one, it is provider-specific; a review must establish it. Do not derive it from attempt key, do not assume multiple distinct Provider calls can safely share one external Provider idempotency key. `requestId` is not automatically a substitute for any separate provider-required key. |
| 4. Provider requestId | **`requestId`** (D-07/D-14 accepted identity for a logical external call) | Caller-generated for exactly one logical call; unique per logical call. Lookup/reconciliation for that call uses this original requestId. Different logical calls need distinct requestIds. |
| 5. Same-call lookup, reconciliation, replay | retain original **`logicalCallId` + `requestId` + same attempt** | A lookup/reconciliation/replay is not a new provider invocation or new logical call. It appends evidence under the same call and returns/stores the same outcome; never allocates new requestId, does not create a new attempt. |
| 6. New Attempt / new logical call | **new identity at the applicable layer** | New Attempt → new `attemptId`/`attemptNo` and new attempt idempotency key `taskId:newAttemptNo`; old attempt-scoped identity must not be reused. New logical call within the same Attempt → new `logicalCallId` and new `requestId`; it cannot reuse/overlap old call IDs. There is no reverse route: a new call does not inherit the old call's lookup identity. |

- **`attemptIdempotencyKey` in `AttemptCallEvidence` is the attempt-level key from row 1, not a Provider call-level key.** It is shared across all logical calls of one Attempt only because it labels the Attempt's execution; sharing it does not authorise a Provider-side dedupe claim for those calls.
- **`providerCallIdempotencyKey` is not a required evidence field in R2** because D-07 defines no such key. If a later reviewed provider contract supplies one, add an explicitly reviewed Provider-specific idempotency field only after separate review; never default one to the attempt key and never share it across distinct calls.
- **GAP-07-02 (independent design gap, OPEN):** D-07 does not define a Provider-call-level idempotency key. R2 therefore makes no claim that repeated distinct calls are provider-deduped. Until a reviewed contract exists, a provider's `requestIdempotent` capability can only be recorded/used in the R1 H-C01 capability matrix; it never establishes safe sharing of one key across distinct calls. No H-C01 decision is presumed.
- **V07-13 unification (R2-01):** V07-13 now means: the D-07-required per-Attempt idempotency key and each logical call's requestId are **verifiable through test-only append-only `AttemptCallEvidence` linked by taskId + attemptId**. It does **not** mean Batch B's accepted `TaskAttempt` has a `requestId` field; no such field exists or is assumed. The original requirement “每个 attempt 记录幂等键与 requestId（可查证）” is unchanged and not lowered: missing evidence/link still fails the case.

## 3. Positive / negative / fault coverage (details in `06`)

R0 V07-01..18 and R1 V07-19..36 remain. R2 adds identity/key-boundary cases **V07-37..43** (all NOT RUN); `11-R1-R2-CASE-MAP.csv` is the complete R1→R2 ledger and `10-R1-R2-REVISION-REPORT.md` the rationale.

| Group | Case IDs | Focus |
|---|---|---|
| Outbox persistence & crash restoration | V07-01, 02, 03, 16, 17 | same-transaction outbox; crash before enqueue; queue loss; partial rollback; relay exactly once |
| Duplicate delivery / idempotency | V07-04, 05, 06, 12, 15, 18 | sequential dup; success/awaiting/accepted not re-run; same-key conflict; at-most-one accepted |
| Worker-completion crash & write-back | V07-07, 08 | no duplicate accepted; no re-execution after writeback before ACK |
| Provider timeout / requestId / unknown | V07-09, 10, 11, 13, 14 | lookup/retry requestId; no lookup → unknown/manual; lookup no record → unknown; requestId unique/recorded |
| **R1 capability combinations** | V07-19..28 | independent lookup/idempotency capabilities; four combinations; found-success/found-failure/in-progress/not-found/ambiguous outcomes; original requestId |
| **R1 AttemptCallEvidence** | V07-29..36 | required fields; multiple logical calls per attempt; logicalCallId/requestId uniqueness; lookup original id; no silent new id; queries; append-only; coverage |
| **R2 identity/key boundaries** | V07-37..43 | attempt vs logical-call vs provider-call key vs requestId; per-call requestId isolation; new Attempt/new call boundaries; lookup/replay same IDs; V07-13 evidence-link rewrite; undefined Provider-call key = GAP-07-02 |
| Atomicity of required writes | V07-16 | precommit/after-first-write rollback both business+outbox; later valid retry succeeds |
| Final cardinality & D-09 gate | V07-18 | all injected paths accepted ≤1; only valid D-09 acceptance; queue done never accepted |

The full expected-state/permitted-write/forbidden-write/evidence fields for V07-01..43 are in `06` §2.

## 4. Test environment / evidence requirements (planned, not run)

- Isolated `research/g1-batch-c/` (proposed; not created), synthetic tasks/attempts, **temp `MAICUT_DATA` only**, fake clock/controlled future, test-only fake Provider/queue, existing Node 20.19.5/Vitest 2.1.9 etc; no new dependency; no production Redis/DB/data/key.
- P = file-backed reload/test-only stop is simulation only; R = controlled scheduler/barrier is not real concurrency proof; T = reference-store atomicity via fault injection; S/C = sequential/contract; all per `06`.
- Each case records pre/post snapshot with hashes, outbox/call log, requestId/idempotency evidence chain, capability flags, fault trace, expected vs actual, verdict, date/env/commit. Failures/skips retained.

## 5. Exit criteria and stop rules

- PASS only if **every original VAL-07 pass criterion** is met across the full (original + R1) matrix, with recorded evidence and no original fail trigger. Otherwise FAIL.
- If VAL-06 not accepted, H-06 absent, or any prerequisite FAIL/BLOCKED → VAL-07 BLOCKED.
- Stop/report on duplicate accepted/side effect, lost task, timeout auto retry, unknown as success, missing attempt idempotency key/requestId evidence, missing/inconsistent AttemptCallEvidence, requestId/attempt-key conflation, safe-sharing assumed for distinct provider calls without review, retry based only on idempotency capability, silent requestId regeneration, or unresolved H-C01 affecting the tested combination. Do not change D-07; record and ask Human.
- No execution or implementation authorized; VAL-07 remains NOT RUN.
