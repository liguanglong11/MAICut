# 04 — Key Interface Contracts (R3 CANDIDATE DRAFT)

> **R3 DRAFT ONLY — candidate interface shapes for VAL-05/06/14 review. No code is deployed, no implementation is authorised.** Names are illustrative; semantic invariants and separation of responsibilities are the review targets. R1/R2 changes remain; R3 adds only the idempotent replay-precedence protocol in `§1.2.1`; see `10` for R2→R3, `08` for R1→R2 and `09` for R0→R1.

## 1. Business store ↔ execution boundary (VAL-05)

### 1.1 Candidate responsibilities

| Responsibility | Business store / domain | Queue / worker |
|---|---|---|
| Task identity, goal, input refs, priority | **owns** | may receive opaque `taskId` only |
| ProductionTask `status` / acceptance state | **owns** | never writes business status |
| TaskAttempt identity, status, attempts list, lease/evidence | **owns** | may report result to store; no truth in queue payload |
| AcceptedTaskResult + QC/acceptance record | **owns** | queue done/ACK never creates it |
| Delivery scheduling, retry wake-up signal | durable business outbox in D-07 only | queue message; may be lost/duplicated |
| Worker liveness | not business state | worker/lease metadata (detailed D-08) |
| Legacy RenderJob / EnhanceJob | baseline comparison only | not a new domain source of truth |

### 1.2 Candidate repository operations (semantic contract; persistence technology deliberately not selected in this candidate)

```ts
interface TaskRepository {
  create(taskDraft: ProductionTaskDraft): Promise<ProductionTask>;      // idempotent task identity; no queue write here
  get(taskId: string): Promise<ProductionTask | null>;
  listNonTerminal(): Promise<ProductionTask[]>;                        // source for recovery/reconcile, never queue
  transition(input: { taskId: string; expectedRevision: number; to: TaskStatus; reason?: string }): Promise<ProductionTask>;
  // transition rejects illegal states, stale revision; ACCEPTED only through acceptance transaction (future D-09)
  rejectCurrentCandidate(input: { taskId: string; attemptId: string; actor: ActorRef; reason?: string; expectedRevision: number }): Promise<{ rejection: CandidateRejection; created: boolean }>;
  // R3: look up the reject idempotency key FIRST; existing consistent result returns before any guard/revision check.
  // guard (only when no result): Task AWAITING_ACCEPTANCE, attemptID is current SUCCEEDED with no prior rejection;
  // atomically append CandidateRejection + Task OPEN; no new Attempt; idempotent by (taskId, attemptId)
  retryRejectedCandidate(input: { taskId: string; retryOfAttemptId: string; actor: ActorRef; expectedRevision: number }): Promise<{ attempt: TaskAttempt; created: boolean }>;
  // R3: look up the retry idempotency key FIRST; existing consistent result returns before expectedRevision/current-attempt checks.
  // guard (only when no result): Task OPEN, referenced attempt is current SUCCEEDED + has CandidateRejection + no accepted;
  // atomically create exactly one TaskAttempt (attemptNo = max+1, PENDING, createdBy=actor, retryOfAttemptId); Task stays OPEN.
  // idempotent by retryOfAttemptId; no retry without a prior rejection; do not reuse/rewrite the old attempt.
}
interface AttemptRepository {
  beginAttempt(taskId: string, expectedTaskRevision?: number): Promise<TaskAttempt>; // allocate next attemptNo atomically
  get(attemptId: string): Promise<TaskAttempt | null>;
  listByTask(taskId: string): Promise<TaskAttempt[]>;
  transitionAttempt(input: { attemptId: string; expectedStatus: AttemptStatus; to: AttemptStatus; patch?: AttemptPatch }): Promise<TaskAttempt>;
}
interface AcceptedResultRepository {
  append(result: AcceptedTaskResult): Promise<{ result: AcceptedTaskResult; created: boolean }>; // unique taskId/attemptId; append-only
  getByTask(taskId: string): Promise<AcceptedTaskResult | null>;
}
```

**Proposed invariants that the repository contract must enforce (also tested at the in-memory implementation boundary):**

1. Create/read/transition preserve `taskId`, `goal`, `inputRefs`, `createdBy`, `createdAt`; `revision` increments each mutation.
2. `(taskId, attemptNo)` uniqueness and monotonic allocation are enforced atomically; retry = new attempt.
3. At most one accepted result per task; append duplicate for same task/attempt is idempotent (returns existing / conflict), never creates a second.
4. Accepted requires a `SUCCEEDED` attempt of the same task plus QC PASS; `task.status = ACCEPTED` and Accepted insert happen in one business-store transaction (future D-09).
5. Terminal transition cannot be reverted; terminal attempt cannot be modified; `revision`/status guards reject stale writers.
6. No queue status is accepted as an argument/truth for these transitions.
7. R2: `CandidateRejection` is append-only, unique by `(taskId, attemptId)`, and creates no new Attempt/Accepted. Rejection and Task `AWAITING_ACCEPTANCE → OPEN` happen in one business-store transaction; neither is done by `Reconcile`.
8. R2: `retryRejectedCandidate` requires a prior CandidateRejection for the current SUCCEEDED attempt; it creates exactly one new PENDING TaskAttempt with `attemptNo = max(attemptNo)+1`, `createdBy`, `retryOfAttemptId`; Task remains OPEN. Repeated same call returns the existing attempt (unique `retryOfAttemptId`), never a duplicate.
9. R2: If the retry transaction fails, no new Attempt, no orphan record, and no change of Task.status (there is no `RETRYING` TaskStatus) remain; original rejection is still present and Reconcile still returns `REJECTED_AWAITING_RETRY_DECISION` without a hint.
10. R2: A later SUCCEEDED attempt (no rejection for that attempt) enters acceptance independently of an older rejected attempt; no earlier rejection/rejection decision is auto-reused to reject, re-run or accept the newer attempt.
11. R2: Only the highest `attemptNo` is the current attempt; prior attempts (including a rejected SUCCEEDED attempt) are never dispatched again after a new attempt exists.

### 1.2.1 R3 — idempotent replay precedence for rejectCurrentCandidate / retryRejectedCandidate

**This rule is part of the candidate contract only.** It changes no R2 object, no TaskStatus and no Reconcile model; it defines the order of idempotency lookup versus preconditions.

**Operation-scoped idempotency keys**

| Operation | Domain idempotency key | Stored original result to return |
|---|---|---|
| `rejectCurrentCandidate` | `("reject", taskId, attemptId)` — within reject namespace, the prompt's `(taskId, attemptId)` | the existing `CandidateRejection` for that attempt |
| `retryRejectedCandidate` | `("retry", taskId, retryOfAttemptId)` — within retry namespace, the prompt's `(taskId, retryOfAttemptId)` | the existing TaskAttempt whose `retryOfAttemptId` matches (and taskId) |

The operation name namespaces the key: the same ID pair may be used for a reject and for a retry without them colliding. No separate domain aggregate is needed; the durable result record is the idempotency evidence. An implementation may keep an index/ledger keyed by this tuple.

**Required processing order (both operations):**

1. **Derive the operation-scoped key and query the durable idempotency result FIRST** — before checking `expectedRevision`, before requiring `Task.status=AWAITING_ACCEPTANCE`/`OPEN`, and before checking current attempt/latest/rejection preconditions.
2. If a result exists, compare the **canonical request fingerprint** (excluding `expectedRevision`):
   - reject: `(operation='rejectCurrentCandidate', taskId, attemptId, rejectedBy actor, reason)`; `reason` comparison is canonical (absent vs present is part of the canonical form);
   - retry: `(operation='retryRejectedCandidate', taskId, retryOfAttemptId, createdBy actor)`.
   **`expectedRevision` is a precondition, not part of the request fingerprint.** A replay with the original revision, or with a changed current revision, does not become a conflict merely because the revision moved.
3. **Matching fingerprint:** return the original stored result (same CandidateRejection / same TaskAttempt), `created:false`; do not execute again, do not change Task/Attempt/Accepted state, do not update timestamps/revision, do not append a second record/attempt, and do not emit a queue hint.
4. **Same idempotency key but conflicting fingerprint:** return an explicit `IDEMPOTENCY_CONFLICT` error; never overwrite the original result and never create a new record/attempt or change state. (Do not evaluate `expectedRevision`/business guards for this conflict response.)
5. **No existing result:** only then check `expectedRevision` (otherwise `STALE_REVISION`, with no write) and the normal business preconditions for that operation.
6. **Write only after all checks pass**, in a single business-Store transaction: re-read/re-check the idempotency key inside the transaction; then re-check the expected revision and business preconditions; then apply the operation (reject: append CandidateRejection and set Task OPEN; retry: insert new PENDING TaskAttempt `attemptNo=max+1` with retryOfAttemptId/createdBy). If the result now exists at the write-time re-check, apply step 2–4 (return original or explicit conflict) rather than writing. No second record/attempt is possible.

**Transactional consistency requirement:** the key/result lookup, the request-consistency compare and the write decision must participate in the same atomic unit (or a comparable atomic compare-and-insert guarded by a unique key); reading "not found" in a separate read and then writing without re-checking is **not** acceptable. A crash/failure before commit must leave no partial record/state: for rejection neither a rejection-only record nor a status-only change; for retry neither a new Attempt nor a changed Task.status (there is no RETRYING state). Exactly-once **concurrency** is not proven by these rules; Batch B defines sequential/data-contract semantics only. VAL-07/VAL-08 own multi-worker claim/lease/fencing/exactly-once.

**Concrete replay consequences (candidate):**

- After a successful reject, Task is OPEN (not AWAITING_ACCEPTANCE) and the Task revision has advanced. Replaying the identical reject request with the original `expectedRevision` returns the original `CandidateRejection`; no error for “task no longer AWAITING” and no second rejection.
- After a successful retry, the old SUCCEEDED attempt is no longer current (a newer attempt exists, possibly it has already succeeded), and the revision advanced. Replaying the identical retry request with the original `expectedRevision` returns the original new `TaskAttempt`; no new attempt is created even though the old attempt is no longer current.
- A conflict (same key, changed actor/reason for reject or changed actor for retry) returns `IDEMPOTENCY_CONFLICT` without editing the original result. A replay whose only difference is the precondition value (`expectedRevision`) is not a conflict.

**R3 tests:** `05` §1.3 V05-RJ-13..19. **No implementation/tests were executed.**

### 1.3 Candidate delivery/recovery contract — R1 `Reconcile()` decision matrix

`DeliveryHint = { taskId, attemptNo }` is an opaque correlation; it is not a business state. The queue is only a transport hint and **never inspected as truth**.

**`Reconcile()` is a pure, read-only decision function** over the business Store — it does not inspect queue contents, does not create a Task/Attempt/Accepted, and does not mutate Task/Attempt status. It returns one of the decisions below; an authorized caller (or a future implementation in D-07/D-08) may act on it. It is not implemented by this Batch B plan.

```text
type ReconcileDecision =
  | DISPATCH_HINT(taskId, attemptNo)        // only for OPEN + latest attempt PENDING
  | AWAITING_ACCEPTANCE(taskId, attemptId) // current SUCCEEDED with NO rejection; route to acceptance, not execution
  | REJECTED_AWAITING_RETRY_DECISION(taskId, attemptId) // current SUCCEEDED has a CandidateRejection; no hint/acceptance, no auto retry
  | ALREADY_ACCEPTED(taskId, resultId)     // no re-execution; preserve accepted record
  | MANUAL_RECONCILIATION(taskId, attemptId) // UNKNOWN; no auto retry
  | RETRY_POLICY_REQUIRED(taskId, attemptId) // FAILED/CANCELED; no direct retry or reuse of old attempt
  | NO_ACTION(taskId, reason)
  | INCONSISTENT(taskId, reason)
```

**R2 state-combination table** (the current attempt is the highest `attemptNo`, and previous attempts are never used for dispatch; a task has no accepted unless stated):

| Task.status | Current attempt | AcceptedTaskResult | Required Reconcile decision / dispatch | Re-execute? |
|---|---|---|---|---|
| `OPEN` | none | no | `NO_ACTION` — no implicit first attempt; an explicit create/initiate command decides | no |
| `OPEN` | `PENDING` | no | **`DISPATCH_HINT`** for this same `(taskId, attemptNo)`; allowed recovery delivery | **yes, only this row** |
| `OPEN` | `RUNNING` | no | `NO_ACTION` (do not create a duplicate hint); liveness/ownership belongs to future D-08 | no |
| `OPEN` | `SUCCEEDED` — **no CandidateRejection for this attempt** | no | `AWAITING_ACCEPTANCE` — route to D-09 acceptance flow; no re-execution | no |
| `OPEN` | `SUCCEEDED` — **has CandidateRejection** (and no newer attempt) | no | **`REJECTED_AWAITING_RETRY_DECISION`** — no hint, no acceptance re-entry, no auto retry | no |
| `OPEN` | `FAILED` | no | `RETRY_POLICY_REQUIRED` — only an explicit retry policy may begin `attemptNo+1`; the failed attempt is never reused | no |
| `OPEN` | `UNKNOWN` | no | **`MANUAL_RECONCILIATION`** — no blind redelivery and no automatic conversion to retryable | no |
| `OPEN` | `CANCELED` | no | `RETRY_POLICY_REQUIRED` (same as FAILED) — only an explicit policy may begin a new attempt; old attempt is immutable | no |
| `AWAITING_ACCEPTANCE` | `SUCCEEDED` — no rejection for this attempt | no | `AWAITING_ACCEPTANCE` — continue acceptance flow, no re-execution, no new hint | no |
| `AWAITING_ACCEPTANCE` | `SUCCEEDED` — has CandidateRejection | no | `INCONSISTENT` — after rejection Task must be OPEN; no dispatch/acceptance | no |
| `AWAITING_ACCEPTANCE` | any other / none | no | `INCONSISTENT` — do not dispatch; report invariant conflict | no |
| `ACCEPTED` | any | yes | `ALREADY_ACCEPTED` — preserve the AcceptedTaskResult, never re-execute | no |
| `CANCELED` | any | no | `NO_ACTION` — no dispatch | no |
| any except `ACCEPTED` | any | yes exists | `INCONSISTENT` — no dispatch; never silently re-run or discard accepted | no |
| any | >1 non-terminal attempts, or invalid attempt numbering | any | `INCONSISTENT` — no dispatch; report for manual/authorized correction | no |
| no task (orphan hint) | — | — | ignore without creating a Task/Attempt | no |

**R2 ordering rule:** only the current (highest attemptNo) attempt is evaluated. If an older SUCCEEDED attempt is rejected and a new PENDING or SUCCEEDED attempt exists, apply the row for the newest attempt only — a new PENDING may get a hint; a new SUCCEEDED enters a fresh acceptance flow; the old rejection does not block or re-enter that acceptance. Rejection by itself never creates a new Attempt; only the separate explicit retry operation does (below).

**Deadline guard (R1-03):** `deadlineAt` is an optional Task attribute; a passed deadline is a **derived condition**, not a TaskStatus / not `EXPIRED`. If a future Human-approved policy uses it, it may add a guard that denies fresh dispatch or acceptance; Batch B defines no automatic timer or state change. It never turns `UNKNOWN` into retryable and never bypasses the rows above.

**Required invariants of the decision contract:**

1. Input is business Store Task+Attempt state only (plus optional `now`/deadline for the guard). Queue content is not an input and not a source of truth.
2. Only `OPEN` + current `PENDING` attempt yields a delivery hint; **all other Task.status/attempt combinations do not**. In particular an `AWAITING_ACCEPTANCE`+`SUCCEEDED` candidate, an `ACCEPTED` object, an `UNKNOWN` attempt or a `FAILED` attempt must not be re-enqueued as if unfinished.
3. Queue loss/deletion does not lose business Task/Attempt/Accepted records; the only lost thing is a delivery hint. For the eligible row, `Reconcile()` can return a fresh `DISPATCH_HINT` from Store (same taskId/attemptNo); for non-eligible rows it returns the decisions above.
4. `UNKNOWN` is not auto-converted into a retryable state and gets no new hint; D-07 owns lookup/manual reconciliation.
5. `FAILED` does not become a new attempt by itself; an explicit retry policy/authorized command must create `attemptNo+1`, with a new attempt record, never reuse or mutate the old terminal attempt.
6. A `SUCCEEDED` attempt awaiting acceptance is not a dispatch candidate; it routes to acceptance without re-execution. If that current SUCCEEDED attempt has a CandidateRejection, the result is `REJECTED_AWAITING_RETRY_DECISION` — no hint and no acceptance re-entry. `ACCEPTED` is not a dispatch candidate and its AcceptedTaskResult is preserved.
7. `Reconcile()` does not change Task/Attempt/Accepted state, so no state is inferred solely from an action. All transitions remain guarded in the business store.
8. **R1 concurrency boundary:** this contract is a data-level decision, **not** proof of multi-worker concurrency. Batch B checks only duplicate `(taskId, attemptNo)` uniqueness and that duplicate delivery/request does not create duplicate business Task/Attempt; multi-worker claim, lease/fencing, stale-worker rejection and exactly-once remain VAL-07/VAL-08.

**R2 explicit rejection/retry operations (candidate; not implemented here):**

- For a **new request with no existing idempotent result** (R3: lookup precedes this guard), `rejectCurrentCandidate(taskId, attemptId, actor, reason?)` is permitted only for `AWAITING_ACCEPTANCE` + current `SUCCEEDED` attempt with no accepted. In one business-store transaction it appends one `CandidateRejection` and sets Task to `OPEN`; it **does not create an Attempt or Accepted**. The SUCCEEDED TaskAttempt is not changed. Replaying the same key returns the original rejection through the `§1.2.1` ordering (including after Task is OPEN / revision changed).
- For a **new request with no existing idempotent result** (R3: lookup precedes this guard), `retryRejectedCandidate(taskId, retryOfAttemptId, actor)` is permitted only for `OPEN` + a current SUCCEEDED attempt that has a CandidateRejection; it never applies to a rejection alone. In one business-store transaction it creates exactly one new TaskAttempt with `attemptNo = max(attemptNo)+1`, status `PENDING`, `createdBy=actor`, `retryOfAttemptId` pointing to the rejected SUCCEEDED attempt. Task stays `OPEN`; the new attempt becomes current by highest attemptNo. Replaying the same key returns the original attempt through `§1.2.1` even after the old attempt is no longer current/revision changed; no duplicate.
- If the retry transaction fails or is interrupted before commit: no new Attempt exists, Task is still `OPEN` with the rejection, and no `RETRYING` TaskStatus exists; `Reconcile()` still returns `REJECTED_AWAITING_RETRY_DECISION`. No dispatch hint is produced from an unwritten attempt.
- After a successful new attempt, its SUCCEEDED result has no rejection for that attempt, so it enters a **fresh, independent** acceptance flow. The previous rejection applies only to the previous attempt; it is never reused as an acceptance decision for the new candidate. Old SUCCEEDED attempt is never re-executed.
- These operations are **data/contract semantics only** (sequential, same transaction). No multi-worker claim/lease/fencing/exactly-once guarantee is claimed; VAL-07/08 own that.

**No assumption of atomic queue+business write:** absent an outbox (D-07), a crash between business write and queue write is a known gap. VAL-05's design must state it and VAL-07 will test it. Do not label this design “exactly-once”.

**No unconditional create from a queue message:** an orphan/delivery message without a valid business record is ignored/rejected; a duplicate delivery must not create a second business Task or Attempt. This is tested at the data/contract level (sequential tests) in VAL-05/VAL-06; concurrent claim correctness is not proven here.

**Unrecoverable unknown:** if a worker result outcome is UNKNOWN (provider timeout, ambiguous write), candidate TaskAttempt status is `UNKNOWN`; the caller must not mark accepted, must not automatically convert it to retryable, and must not redeliver. D-07 defines the lookup/manual resolution.

**Positive/negative coverage:** see `05` §1.1 (V05-POC-01, 10–12) for the R1 matrix cases, `05` §1.2 for the R2 rejection/retry cases V05-RJ-01..12, `05` §1.3 for R3 idempotent-replay cases V05-RJ-13..19, and the explicitly-not-tested concurrency items.

### 1.4 Sequence — intended boundary (candidate)

```mermaid
sequenceDiagram
    participant Caller as Business caller
    participant Store as Business store (truth)
    participant Q as Queue (hint only)
    participant W as Worker
    participant P as Provider (fake in Batch B)
    Caller->>Store: create ProductionTask (OPEN)
    Caller->>Store: begin TaskAttempt (PENDING, attemptNo=1)
    Store->>Q: delivery hint(taskId, attemptNo)
    Q->>W: deliver hint (may duplicate/lose)
    W->>Store: validate task/attempt; claim attempt → RUNNING
    W->>P: request(requestId, timeout)
    P-->>W: success / error / timeout / pending
    W->>Store: write attempt outcome (SUCCEEDED/FAILED/UNKNOWN)
    Note over Store: queue ack/done is NOT accepted
    Note over Store: D-09 later: QC + human acceptance → AcceptedTaskResult
```

### 1.5 Business boundary to legacy code

- `RenderJob` (in memory, `src/server/render.ts`) and `EnhanceJob` (file/Redis job record, `src/enhance/jobs.ts`) are **legacy execution state**, not acceptable domain records; do not use their status as the new ProductionTask status.
- Batch watcher's `syncBatch` copying job status into `BatchItem` is the concrete read-only example of the boundary gap. Batch B must record that gap, not change it.
- No old `data/docs`/`data/batches`/`data/enhance-jobs` migration or auto-derivation is in Batch B. The new domain candidate is separate.

## 2. Provider interface contract (VAL-14 / D-14)

This is a **candidate** minimal contract that covers the five approved capabilities. Exact field names may change in review; the semantic requirements in §2.5 may not be silently weakened.

### 2.1 Capability surface

```ts
type Capability = 'text' | 'tts' | 'asr' | 'embedding' | 'vision';

type RequestId = string; // caller-generated opaque id for one logical provider call
type ProviderCallContext = { requestId: RequestId; timeoutMs: number; signal?: AbortSignal };

type ProviderErrorCode =
  | 'INVALID_REQUEST' | 'UNSUPPORTED' | 'AUTH' | 'QUOTA' | 'RATE_LIMITED'
  | 'PROVIDER_REJECTED' | 'TRANSIENT' | 'TIMEOUT' | 'CANCELED' | 'INTERNAL';

type ProviderError = {
  code: ProviderErrorCode; message: string;
  retryable: boolean;                 // classification only; callers own retry policy
  delivery: 'not_sent' | 'maybe_sent' | 'unknown' | 'completed';
  providerRef?: string;               // opaque vendor correlation; never a domain id
};
type ProviderUsage = {
  unit: 'tokens' | 'characters' | 'seconds' | 'images' | 'requests' | 'other';
  inputUnits?: number; outputUnits?: number;
  costUsd?: number;                   // estimate/actual marker supplied by caller-adapter contract
  source?: 'provider' | 'estimated' | 'unknown';
};
type ProviderOutcome<T> =
  | { status: 'succeeded'; requestId: RequestId; value: T; usage?: ProviderUsage; providerRef?: string }
  | { status: 'pending'; requestId: RequestId; providerRef: string; usage?: ProviderUsage }
  | { status: 'failed'; requestId: RequestId; error: ProviderError };

type Provider = {
  providerId: string;
  supports(c: Capability): boolean;
  text?: (req: TextRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<TextValue>>;
  tts?: (req: TtsRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<TtsValue>>;
  asr?: (req: AsrRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<AsrValue>>;
  embedding?: (req: EmbeddingRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<EmbeddingValue>>;
  vision?: (req: VisionRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<VisionValue>>;
  // optional reconciliation surface; absence is an explicit “cannot query” capability case:
  lookup?: (ctx: { requestId: RequestId; providerRef?: string; timeoutMs: number }) => Promise<ProviderOutcome<unknown>>;
};
```

Candidate request/value shapes below are deliberately vendor-neutral and minimal; they are **draft**, not approved field-level schema:

| Capability | Request (candidate) | Success value (candidate) |
|---|---|---|
| `text` | `messages: {role:'system'|'user'|'assistant'; content:string}[]; modelHint?: string; responseFormat?: 'text'|'json'` | `{ text: string; json?: unknown }` |
| `tts` | `{ text:string; voice?:string; format?:'mp3'|'wav' }` | `{ audio: ArtifactRef; durationSec?: number }` |
| `asr` | `{ audio: ArtifactRef | InMemoryAudio; language?: string; timestamps?: boolean }` | `{ text: string; segments?: AsrSegment[]; words?: WordTiming[] }` |
| `embedding` | `{ texts:string[]; dimensions?: number }` | `{ vectors:number[][] }` |
| `vision` | `{ operation:'analyze-image'|'image-to-video'|'lipsync'|'video-retalk'; inputRefs: ArtifactRef[]; prompt?: string; durationSec?: number }` | `{ artifacts: ArtifactRef[]; metrics?: Record<string, number|string> }` |

- **Five capability slots only.** `vision.operation` may refine image/video/lipsync work; exact operation vocabulary is a design-review detail. The contract must not add a sixth capability without Human/D14 review.
- All capability methods accept the same `ProviderCallContext`; `requestId` is mandatory and is returned unchanged in every outcome. `AbortSignal`/`timeoutMs` are caller controlled; adapters map them to provider APIs rather than inventing hidden timeouts.
- Domain objects store provider-neutral IDs/references and normalized usage, **not** raw vendor response/object types. Raw diagnostics may be kept as a separately permissioned artifact/reference, not embedded in ProductionTask/Attempt/Accepted fields.

### 2.2 Timeout, retry, cancel, unknown (normative candidate behavior)

1. **Timeout is not permission to retry blindly.** If a call may have reached the provider and no result is returned, adapter returns `status:'failed'` with `code:'TIMEOUT'`, `delivery:'maybe_sent'|'unknown'`. Caller must treat the attempt as UNKNOWN and, per D-07, query via requestId/providerRef or send to manual resolution when lookup is unsupported.
2. **Provider adapters do not silently retry calls after send.** A transport-level retry is allowed only where the adapter can prove the request was not delivered or where the provider supports idempotent lookup for the same requestId; retries are owned by the calling orchestration (D-07), not hidden inside vendor calls.
3. **RequestId ownership:** caller generates one RequestId before dispatch, persists it with the logical provider call evidence, and passes unchanged on any permitted lookup/retry. A new logical call gets a new RequestId. If a provider cannot accept/return an external id, the adapter maps requestId↔providerRef locally; providerRef is opaque and not the domain call identity.
4. **Retryable** is a classification hint only (e.g. RATE_LIMITED/TRANSIENT may be retryable; INVALID_REQUEST/AUTH/QUOTA normally are not). No contract test may assert “retry automatically” without D-07 policy. There is no “retry on every error” loop.
5. **Cancel/abort** returns a structured `CANCELED` error when it can be proven local cancellation stopped the call; an already-sent ambiguous call follows the same UNKNOWN path. Do not convert cancellation into an Accepted result.
6. **Usage:** every success and, when available, failure should supply normalized usage in ProviderUsage. Missing usage is `source:'unknown'` and must not be invented; cost/usage logging is D-20's later scope.
7. **Pending/async operations** (current image-to-video/lipsync-like flows): the interface may return `pending` with a providerRef. Caller polls via adapter; the same requestId is kept. If polling eventually cannot determine outcome, return failed TIMEOUT/UNKNOWN; never self-accept.

### 2.3 Fake Provider and contract tests (no real network)

- A candidate `FakeProvider` (test-only) is configurable with a scripted queue of deterministic outcomes per capability: success, error, timeout/maybe_sent, pending→success/failure, cancellation, unsupported capability. It records each call's `requestId`, request shape and context, and asserts no network is used.
- Contract tests must prove: `requestId` is echoed unchanged; every failure has code/retryable/delivery; timeout does not automatically re-invoke; usage propagation; async pending uses providerRef; `lookup` absence yields the explicit unknown/manual outcome; unsupported capability rejected before any provider side effect.
- No credential or real API key is read for these tests. `MAICUT_TOKEN`/Provider creds are unrelated; no network path may be executed by a fake suite.
- The existing `LipSyncProvider` in `src/ai/lipsync.ts` demonstrates dependency injection (`deps.provider`, fake clock) — reuse the *pattern* in tests; it is not the five-capability interface and must not be mistaken for it.

### 2.4 DashScope first-phase adaption boundary

- **D-14 keeps** MAICUT-owned interface + **existing DashScope direct** for first phase; no AI SDK 7, no LiteLLM, no gateway, Node stays **20.19.5**. The adapter is where DashScope URLs, model names, headers and vendor-shaped payloads live; domain/endpoints callers receive normalized values.
- Current baseline to be migrated later (read-only inventory, no code change in this plan):
  - text: `src/chat/llm.ts`, `src/compliance/adjudicate.ts`, `src/text/translate.ts` (DashScope chat completions);
  - tts: `src/tts/qwen.ts`; asr: `src/asr/realtime.ts`; embedding: `src/assets/embed.ts`;
  - vision/async: `src/ai/image-to-video.ts`, `src/ai/videoretalk.ts`; lipsync-specific `src/ai/lipsync.ts` provider (`create/poll`).
- **Credential boundary:** future adapter owns credential lookup/output via env/secret store; credentials must never enter Domain objects/logs/tests; repeated local `apiKey()` wrappers (6 found) and separate `videoretalkApiKey()` are baseline facts to remove only in a later authorized implementation task, not in Batch B.
- **Batch B scope ends at contract + fake + static audit.** A future production migration/adapter requires its own authorization. No claim is made that actual calls go through this interface yet.

### 2.5 Contract review checklist

- Five capabilities covered; no sixth/gateway needed.
- Every capability request/outcome has `requestId`, `usage` where relevant, structured error with retryable/delivery.
- Timeout/ambiguous result is UNKNOWN, not success; no blind retry; lookup optional and explicit.
- Domain never imports vendor SDK types; no credentials in objects/logs.
- Fake provider proves contract without real network; Node 20.19.5/no new AI SDK/gateway/no gateway service verified.
- Existing direct-call sites recorded with disposition: 0 bypass **or** each has a Human-accepted migration exception (H-B03). When a bypass is merely an exception, do not call it “migrated” or “all calls via interface”.

## 3. Required review / approval boundary

These contract drafts do not authorize:

- implementation in `src/` or a production Provider;
- a new DB, queue framework, AI SDK, LiteLLM, gateway, Node change or dependency;
- real API calls/keys or production data;
- conversion of any queue done event into failure, success or accepted result.

Draft amendments are expected during ChatGPT review. The candidate may be revised by a new candidate file only; the accepted CANDIDATE-02/HDR/decision-register are not modified.
