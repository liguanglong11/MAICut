# 04 — Key Interface Contracts (R0 CANDIDATE DRAFT)

> **DRAFT ONLY — candidate interface shapes for VAL-05/06/14 review. No code in this file is deployed, and no implementation is authorised.** Names are illustrative; semantic invariants and the separation of responsibilities are the review targets.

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

### 1.3 Candidate delivery/recovery contract (not D-07 outbox implementation)

```text
DeliveryHint = { taskId, attemptNo } (opaque correlation only)
Dispatch(delivery)  → enqueue to queue (at-least-once; best-effort transport)
Reconcile()         → read business store (Task/Attempt non-terminal), emit missing DeliveryHints; never consults queue as truth
Worker.handle(hint) → read business task/attempt; if invalid/terminal, drop/ack; else execute and record an attempt
Queue.ack/done      → transport housekeeping only; does NOT set task/accepted status
```

- **Recovery property:** clearing/deleting/recreating the queue must not lose the business record, and a reconciliation pass over non-terminal business records must re-create the needed delivery hints. This is a property to test in VAL-05's isolated prototype; before H-06 it is only prose.
- **No assumption of atomic queue+business write:** absent an outbox (D-07), a crash between business write and queue write is a known gap. VAL-05's design must state it and VAL-07 will test it. Do not label this design "exactly-once".
- **No unconditional create from a queue message:** an orphan/delivery message without a valid business record is ignored/rejected; a duplicate delivery must not create a second attempt or accepted result. Whether duplicate handler is idempotent is tested with D-06 constraints / future D-07.
- **Unrecoverable unknown:** if a worker result outcome is UNKNOWN (provider timeout, ambiguous write), candidate TaskAttempt status is `UNKNOWN`; the caller must not mark accepted or blindly retry. D-07 defines lookup/manual resolution.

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
