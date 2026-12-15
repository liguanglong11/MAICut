# 03 — Candidate Domain Model & Relationships (VAL-06 / D-06) — R1 CANDIDATE

> **R1 CANDIDATE ONLY.** Field names, enums and invariants below are proposals for VAL-05/06 review and schema-prototype validation. They are not an approved production schema or a validation result. HDR-mandated responsibilities and fields are preserved; additions are marked “candidate”. R1 changed the candidate task vocabulary (no `EXPIRED` status), clarified immutability vs business finality, and bounded concurrency claims — see `08`.

## 1. Common value types (candidate)

```ts
type IsoInstant = string;        // RFC3339/UTC, e.g. 2026-12-16T00:00:00.000Z
type Sha256Hex = string;         // lowercase 64-hex from real content bytes
type ActorRef = { kind: 'human' | 'role' | 'system'; id: string };
type InputRef = {
  kind: 'document_version' | 'asset' | 'external_file';
  id: string;
  version?: number;              // required for document_version in this candidate
  sha256: Sha256Hex;             // immutable content fingerprint
};
type ArtifactRef = {
  artifactId: string;
  uri: string;                   // opaque locator; never an auth credential
  sha256: Sha256Hex;
  bytes: number;
  mime?: string;
};
type AttemptError = {
  code: string;                  // stable MAICUT error code, e.g. PROVIDER_TIMEOUT
  message: string;
  retryable: boolean;            // classification only; never an auto-retry command
  delivery: 'not_sent' | 'maybe_sent' | 'unknown' | 'completed';
};
type CostRecord = { amountUsd: number; source: 'provider' | 'estimated' | 'manual'; };
```

- IDs are opaque strings. Recommended generation: UUID (existing `node:crypto.randomUUID`); **never** use process-local `job_${seq}` or a queue key as a domain ID.
- Timestamps are UTC strings; display timezone is not persisted in the object. `null` is preferred over absent for “not applicable” once schema is settled.
- `Sha256Hex` must be from actual artifact bytes; placeholder/empty hash is invalid. No full credentials, cookies or API keys may be stored in any field.

## 2. ProductionTask (candidate)

| Field | Type | Required | Meaning / constraint | Mutability |
|---|---|---:|---|---|
| `schemaVersion` | literal `1` | yes | candidate version marker | immutable |
| `taskId` | string (opaque) | yes | global unique identity | immutable |
| `goal` | string (non-empty) | yes | business goal/objective (HDR: 目标) | immutable after create |
| `inputRefs` | `InputRef[]` | yes (≥1 proposal) | pinned input refs (document version/hash etc.) | immutable after create |
| `status` | `TaskStatus` | yes | business state only; see §4 | guarded transitions only |
| `createdBy` | `ActorRef` | yes | creator (human/role/system) | immutable |
| `priority` | integer (default 0) | yes | scheduling priority hint; not a state | can change while non-terminal (candidate) |
| `createdAt` | `IsoInstant` | yes | creation time | immutable |
| `updatedAt` | `IsoInstant` | yes | last write time | updated with mutation |
| `revision` | integer ≥1 | yes | optimistic-concurrency revision; increments each accepted mutation | system-managed |
| `deadlineAt` | `IsoInstant` | optional | optional time attribute only; expiry is an evaluated condition/guard, **not a TaskStatus**; no implicit timer | guarded mutation |
| `acceptedResultId` | string | conditional | present iff an AcceptedTaskResult exists for this task | set only with accepted record |
| `canceledAt` | `IsoInstant` | conditional | cancellation audit | set only on cancellation |

**R1 recommended TaskStatus:** `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED`.

- `OPEN` — the task exists and is not yet in acceptance. It covers a not-yet-attempted task and a task whose failed/unresolved attempts leave work to decide. It does **not** imply a delivery is due; delivery eligibility is a separate Reconcile decision (seed `04` §1.3).
- `AWAITING_ACCEPTANCE` — a successful candidate exists and the task is awaiting the future D-09 QC/human gate. It is not queue completion and does not authorize re-execution. Reconcile must not dispatch it again.
- `ACCEPTED` — a business decision outcome: exactly one `AcceptedTaskResult` exists for the task. R1 separates record immutability (candidate data rule) from business revocation/replacement (not decided; see §7 and H-B02).
- `CANCELED` — an authorized business termination before acceptance; no new attempt or acceptance in this candidate state.
- **EXPIRED is not a TaskStatus in R1.** R0 added `EXPIRED` for a possible time policy; R1 removes it because it is a deadline condition/lifecycle attribute, not an independent business state. `deadlineAt` (optional) expresses the time; a passed deadline is a derived guard (see `04` §1.3), not a stored state. Any expiry policy that needs a terminal record should use an explicit authorized transition (e.g. `CANCELED` with reason) and a future decision; Batch B defines none.
- **`UNKNOWN` is not a TaskStatus** — it exists only as a TaskAttempt status for an ambiguous execution outcome/manual hold (see §3 and §6.2).
- **No `FAILED` task state:** failures are facts about an attempt; a task stays `OPEN` for a retry decision, or may be `CANCELED` by an authorized action.
- Business status values are never queue/job states (`queued/rendering/processing/done`); they do not include `running`, `job done` or worker state.

## 3. TaskAttempt (candidate)

| Field | Type | Required | Meaning / constraint | Mutability |
|---|---|---:|---|---|
| `schemaVersion` | literal `1` | yes | candidate version | immutable |
| `attemptId` | string (opaque) | yes | unique attempt identity | immutable |
| `taskId` | string | yes | must reference an existing ProductionTask | immutable |
| `attemptNo` | positive integer ≥1 | yes | 1..n monotonic per task; unique `(taskId, attemptNo)`; never reused | immutable |
| `createdAt` | `IsoInstant` | yes | creation time | immutable |
| `status` | `AttemptStatus` | yes | see §4 | guarded transitions only |
| `workerId` | string | conditional | worker which executes/executed this attempt | set by claim; immutable after terminal |
| `lease` | `{owner: string; expiresAt: IsoInstant; fencingToken: integer}` | optional | HDR lease; detailed lease semantics are for D-08 | updated only per future lease rules; immutable after terminal |
| `startedAt`; `finishedAt` | `IsoInstant` | conditional | actual start/end times | set once per state transition |
| `error` | `AttemptError` | conditional | present for FAILED (and may explain UNKNOWN/cancel) | immutable once terminal |
| `rendererVersion` | string | conditional/optional | the renderer/revision identifier used (HDR) | fixed at start; immutable after terminal |
| `cost` | `CostRecord` | optional | normalized spend estimate/actual (HDR; D-20 detail later) | append/update only predates acceptance freeze |
| `outputRef` | `ArtifactRef` | conditional | produced output; required for SUCCEEDED in this candidate; must agree with hash | immutable after set / terminal |

**Candidate AttemptStatus:** `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN`.

- `SUCCEEDED` means a technical output/candidate exists; **it is not acceptance**. A successful attempt may later be accepted by D-09's gate, but an Accepted result is a different object.
- `UNKNOWN` is a non-terminal **manual reconciliation hold** for ambiguous provider/execution outcomes; it is not success and does not auto-retry. D-07 defines the eventual reconciliation/manual resolution. (D-07/D-08 will add the full requestId/reconciliation and lease/fencing semantics; this candidate only reserves complete fields.)
- `attemptNo` identifies retries: a retry is a **new attempt** (attemptNo+1) of the same task. There is no “reset same attempt to PENDING”.
- `workerId`/`lease.owner` may diverge after a future takeover; D-08 must define the canonical owner semantics. This candidate does not claim lease/fencing correctness.
- Candidate intent: at most one non-terminal attempt per task. In Batch B this is checked only as **sequential data/contract uniqueness** (same `(taskId, attemptNo)` cannot be duplicated); it does **not** prove multi-worker concurrent claim correctness, lease/fencing, stale-worker write rejection or exactly-once. Those remain VAL-07/VAL-08 (seed `05` §1.1).

## 4. AcceptedTaskResult (candidate)

| Field | Type | Required | Meaning / constraint | Mutability |
|---|---|---:|---|---|
| `schemaVersion` | literal `1` | yes | candidate version | immutable |
| `resultId` | string (opaque) | yes | unique accepted result id | immutable |
| `taskId` | string | yes | must reference a ProductionTask; **at most one accepted per task** | immutable |
| `attemptId` | string | yes | must reference a SUCCEEDED attempt of the same task; at most one accepted per attempt | immutable |
| `outputRef` | `ArtifactRef` | yes | immutable accepted artifact reference (sha256/bytes) | immutable |
| `hash` | `Sha256Hex` | yes | content hash; must equal `outputRef.sha256` | immutable |
| `acceptedAt` | `IsoInstant` | yes | time of actual acceptance | immutable |
| `acceptedBy` | `ActorRef` | yes | who accepted (D-09; real role list to be Human-designated) | immutable |
| `qc` | `{ status:'PASS'; checkedAt?: IsoInstant; reportRef?: string; findings?: string[] }` | yes | QC snapshot; this candidate requires `status='PASS'` for an Accepted object | immutable |

- This candidate has **no** status/lifecycle of its own: existence means accepted. It is written only at the D-09 gate (QC + Human acceptance) and is **fully immutable**.
- **R1 split — record immutability vs business finality:** (1) once created, an AcceptedTaskResult record is **immutable in place** and cannot be edited/deleted by this candidate; that is a data-integrity rule. (2) Whether business may later revoke, deprecate or replace an accepted result is **not decided by (1)**. No revocation, replacement or supersession transition/schema is in Batch B; if needed later, it requires a separate Human/D-09 decision. The candidate only lacks such transitions; it does not assert permanent irrevocability.
- Accepted can never come from queue done, an unsuccessful attempt, or automated QC alone.
- `qc.reportRef` may be opaque; D-09 defines who accepts and the permitted rejection path. The candidate does not implement acceptance workflow.

## 5. Relationships (ER diagram + flow)

```mermaid
erDiagram
    PRODUCTION_TASK ||--o{ TASK_ATTEMPT : "has attempts (1..n)"
    PRODUCTION_TASK ||--o| ACCEPTED_TASK_RESULT : "at most one accepted"
    TASK_ATTEMPT ||--o| ACCEPTED_TASK_RESULT : "may be accepted (0..1)"
    PRODUCTION_TASK {
      string taskId PK
      string goal
      string status
      string createdBy
      int priority
    }
    TASK_ATTEMPT {
      string attemptId PK
      string taskId FK
      int attemptNo
      string status
      string workerId
      string errorCode
      string outputRef
    }
    ACCEPTED_TASK_RESULT {
      string resultId PK
      string taskId FK
      string attemptId FK
      string outputRef
      string hash
      string acceptedBy
    }
```

```text
Business store (truth):  ProductionTask ──1:n── TaskAttempt ──0:1── AcceptedTaskResult
                                  │                 │
                                  └─ current status │
Queue (hint only):  delivery(taskId, attemptNo) ──> worker ──> execution result / attempt record
Provider boundary:  task attempt ──> provider request (requestId) ──> normalized outcome
```

**Cardinality / constraints**

| Rule | Candidate constraint |
|---|---|
| Every attempt has a task | `TaskAttempt.taskId` must resolve; no orphan attempt |
| Every accepted has task+attempt | both refs required; attempt must be SUCCEEDED and of same task |
| At most one accepted per task | unique business index on `AcceptedTaskResult.taskId` |
| At most one accepted per attempt | unique index on `AcceptedTaskResult.attemptId` |
| Attempt numbering unique | unique `(taskId, attemptNo)`; positive; monotonic; never reused |
| Accepted artifact integrity | `accepted.hash == accepted.outputRef.sha256`; non-empty actual hash |
| Reference integrity | all FK references are enforced by the reference repository; Zod alone cannot express cross-record uniqueness |
| Terminal integrity | accepted/canceled task has no outgoing transition in this candidate state machine; terminal attempts are immutable. Business revocation/replacement is not defined (R1-04). |

## 6. State machines (candidate)

### 6.1 ProductionTask

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> AWAITING_ACCEPTANCE: candidate result succeeds (D-09 gate precondition)
    AWAITING_ACCEPTANCE --> OPEN: rejected / new attempt needed (candidate)
    AWAITING_ACCEPTANCE --> ACCEPTED: create AcceptedTaskResult (D-09; same transaction)
    OPEN --> CANCELED
    AWAITING_ACCEPTANCE --> CANCELED
    ACCEPTED --> [*]
    CANCELED --> [*]
```

| From → to | Guard (candidate) | Caller/owner |
|---|---|---|
| — → `OPEN` | validated create; `createdBy`, goal/input refs valid | business store |
| `OPEN` → `AWAITING_ACCEPTANCE` | an attempt for this task is `SUCCEEDED` and is presented as a candidate; no accepted exists | business transition (future D-09) |
| `AWAITING_ACCEPTANCE` → `OPEN` | human rejection/another attempt needed; no accepted created | future D-09 decision path |
| `AWAITING_ACCEPTANCE` → `ACCEPTED` | QC PASS + named acceptance (D-09) **and** AcceptedTaskResult inserted atomically | future D-09 gate |
| `OPEN`/`AWAITING_ACCEPTANCE` → `CANCELED` | cancellation allowed before acceptance; reason/audit recorded | authorized business action |
| `ACCEPTED`, `CANCELED` | terminal in this candidate model — no outgoing transition | — |

- A queue `done` event cannot make a task `AWAITING_ACCEPTANCE` or `ACCEPTED`; only the business transition rules (and future D-09) may.
- A `FAILED` attempt leaves task non-terminal (`OPEN` candidate); retry uses a new attempt. A `SUCCEEDED` attempt alone is **not** `ACCEPTED`.
- `AWAITING_ACCEPTANCE` and the four-state TaskStatus vocabulary are R1 **candidate recommendations for H-B01**; they are not approved. R0's `EXPIRED` state was removed in R1 as a redundant state (see `08` R1-03). `deadlineAt` is only a candidate attribute and is evaluated by an explicit guard if an expiry policy is later approved; it never auto-creates a state in Batch B.
- **R1-01 link:** Reconcile must use the R1 Task+Attempt state-combination table in `04` §1.3, not “all non-terminal tasks re-enqueue”.

### 6.2 TaskAttempt

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> RUNNING: claim
    PENDING --> CANCELED
    RUNNING --> SUCCEEDED: output exists; not accepted
    RUNNING --> FAILED
    RUNNING --> CANCELED
    RUNNING --> UNKNOWN: ambiguous outcome — manual hold
    UNKNOWN --> SUCCEEDED: reconciliation proves output
    UNKNOWN --> FAILED: reconciliation/manual resolves failure
    UNKNOWN --> CANCELED: manual cancel resolution
    SUCCEEDED --> [*]
    FAILED --> [*]
    CANCELED --> [*]
```

- Terminal = `SUCCEEDED | FAILED | CANCELED`. `UNKNOWN` is non-terminal and **cannot auto-retry**; it must be explicitly resolved. D-07 defines requestId/lookup/manual rules; D-08 defines lease/fencing ownership and stale worker rejection.
- Retry: create a new TaskAttempt with `attemptNo+1`; never rewrite the old attempt's terminal state.
- Cancellation: attempt can become CANCELED from PENDING/RUNNING/UNKNOWN per guarded action; a task canceled does not imply its already-created Accepted (none can exist if task was non-accepted) is modified.
- Expiry: no auto-expiry of attempts in this candidate; future lease expiry semantics belong to D-08 (not validated here).
- `UNKNOWN` is a candidate state added to give D-07 its required "unknown + manual" home; it is not a PASS path and does not create Accepted.

## 7. Idempotency, uniqueness, immutability (candidate)

1. **Identity:** `taskId`, `attemptId`, `resultId` are unique opaque IDs. Domain identity never equals queue job id or worker pid.
2. **Attempt key:** canonical idempotency key is `taskId + ':' + attemptNo`; `(taskId, attemptNo)` is unique and `attemptNo` monotonic. Does not require a new stored field (derived).
3. **Retry boundary:** retry means create a **new attempt**; old attempt is immutable after terminal. Repeat execution must not create a second accepted for same task/attempt.
4. **Acceptance uniqueness:** unique `AcceptedTaskResult.taskId` and `attemptId`; schema-level tests plus store-enforced constraints. If duplicate acceptance request is received, candidate behavior is “return existing accepted result / report duplicate conflict” — **never create a second record**. Exact idempotency transport is D-07.
5. **Idempotent creation (later D-07):** outbox/command idempotency key will be `taskId:attemptNo`; `requestId` identifies external Provider calls. Batch B does not claim these guarantees, only provides identity.
6. **Unknown:** `TaskAttempt.status=UNKNOWN` is not success/failed, cannot be accepted, and no blind retry; later D-07 must provide lookup/manual handling.
7. **Immutability after terminal:** TaskAttempt terminal record and AcceptedTaskResult are immutable (append-only revision history if a future policy needs correction; no in-place mutation). ProductionTask immutable fields: `taskId`, `goal`, `inputRefs`, `createdBy`, `createdAt`; guarded mutable: `status`, `priority`, `revision`, `updatedAt`, `deadlineAt`, `acceptedResultId`, terminal timestamps.
8. **Reference integrity:** TaskAttempt.taskId and AcceptedTaskResult.taskId/attemptId must resolve; acceptance attempt must be `SUCCEEDED` of same task; accepted hash must match the referenced artifact.
9. **No queue-derived fields:** candidate domain records contain no queue job state/lease ownership from queue; optional diagnostic link to a queue message must never be authoritative.
10. **Migration:** no auto-migration from current `RenderJob`, `BatchItem`, `EnhanceJob` or `build/jobs`. Existing docs/history schema is not modified. A future adoption of these objects needs an explicit mapping/migration authorization.

## 8. How this supplies VAL-07–10 (not proof of them)

| Later validation | Batch B input used | Not claimed yet |
|---|---|---|
| VAL-07 O-07 outbox / idempotency / requestId | `(taskId, attemptNo)` identity, unique attempt numbering, `requestId` context/outbox hint location design, unknown hold semantics | outbox atomicity, actual duplicate suppression, requestId reconciliation |
| VAL-08 lease / fencing / retry / dead-letter | `lease` shape, terminal immutability, no re-use of attemptNo, retry = new attempt, UNKNOWN state | lease ownership, monotonic fencing enforcement, stale-worker rejection, retry/backoff/dead-letter |
| VAL-09 acceptance boundary | AcceptedTaskResult fields/qc/acceptedBy/unique task+attempt; task state `AWAITING_ACCEPTANCE → ACCEPTED` candidate | **who may accept (VAL-09/D-09 decision, not a VAL-06 blocker)**; QC gate, rejection workflow, actual acceptance implementation |
| VAL-10 partial recovery | TaskAttempt/outputRef artifact identity and immutable inputRefs/hash; task-level ledger | item-level recovery granularity, partial success semantics/recovery implementation |

All the above are candidate fields for review. HDR responsibilities stay unchanged; any proposal that would alter them must be rejected or brought to Human.

## 9. Candidate open design questions (not silently decided)

- R1-03 recommendation for H-B01: the four-state TaskStatus above; `EXPIRED` is not a TaskStatus (time condition/guard only). `AWAITING_ACCEPTANCE` remains a candidate (not approved).
- R1-04: record immutability is a candidate data rule; **business revoke/replace/supersession is not decided here and is outside Batch B scope**. `AcceptedTaskResult` has no revocation/supersession schema or transition in this candidate.
- `UNKNOWN` is a candidate TaskAttempt state only (recommended); it is not a TaskStatus and D-07 still owns reconciliation mechanics.
- `deadlineAt` is an optional time attribute; automatic expiry is not implemented or required in Batch B.
- Exact semantics of `workerId` vs lease.owner under takeover (defer D-08; candidate field shape only).
- Multi-worker concurrent claim/lease/fencing correctness is explicitly **not verified by Batch B** (VAL-07/VAL-08).
- Field names/types (e.g. `goal` vs `objective`, `cost` shape, `priority` integer) are technical design choices for review, not Human strategic decisions unless they change D-06 duties.
