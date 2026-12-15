# 03 — Candidate Domain Model & Relationships (VAL-06 / D-06) — R3 CANDIDATE

> **R3 CANDIDATE ONLY.** Field names, enums and invariants below are proposals for VAL-05/06 review and schema-prototype validation. They are not an approved production schema or a validation result. HDR-mandated responsibilities and fields are preserved; additions are marked “candidate”. R2 rejection/retry path remains; R3 adds only idempotent-replay precedence (no new field, TaskStatus or aggregate). See `10` for R2→R3, `08` for R1→R2 and `09` for R0→R1.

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
| `status` | `TaskStatus` | yes | business state only; see §4. R2 adds no new TaskStatus | guarded transitions only |
| `createdBy` | `ActorRef` | yes | creator (human/role/system) | immutable |
| `priority` | integer (default 0) | yes | scheduling priority hint; not a state | can change while non-terminal (candidate) |
| `createdAt` | `IsoInstant` | yes | creation time | immutable |
| `updatedAt` | `IsoInstant` | yes | last write time | updated with mutation |
| `revision` | integer ≥1 | yes | optimistic-concurrency revision; increments each accepted mutation | system-managed |
| `deadlineAt` | `IsoInstant` | optional | optional time attribute only; expiry is an evaluated condition/guard, **not a TaskStatus**; no implicit timer | guarded mutation |
| `acceptedResultId` | string | conditional | present iff an AcceptedTaskResult exists for this task | set only with accepted record |
| `candidateRejections` | `CandidateRejection[]` | yes (empty array allowed) | R2 append-only rejection/disposition records; see §2.1; never rewritten | append-only only |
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

### 2.1 CandidateRejection — minimal R2 disposition record

`CandidateRejection` is an **append-only subrecord owned by ProductionTask**, not a new top-level aggregate/queue state. It is the mandatory durable record for “the human rejected this successful candidate”. It distinguishes “reject current result” from “decide to re-execute”: a rejection alone creates no Attempt and is not a retry order.

```ts
type CandidateRejection = {
  rejectionId: string;       // unique, immutable
  attemptId: string;         // must be the task's current SUCCEEDED attempt at rejection time
  rejectedAt: IsoInstant;
  rejectedBy: ActorRef;
  reason?: string;
  // NOT a field: “retryRequested”. Retry is a separate explicit operation/Attempt (see §3).
};
```

- `ProductionTask.candidateRejections` is an append-only array; at most one rejection for a given `attemptId`; at least one is required before a retry may reference that attempt.
- A rejection never changes the SUCCEEDED Attempt and never creates an AcceptedTaskResult. Rejecting the same attempt a second time is idempotent: return the existing record; do not append a duplicate or change `Task.status` again. **R3:** the idempotency lookup by `('reject', taskId, attemptId)` occurs before state/revision guards; a matching replay returns the original record even after Task is OPEN and revision changed (see §6.4).
- The API-level structure and exact method names are candidates; the data/record semantics are the review point.
## 3. TaskAttempt (candidate)

| Field | Type | Required | Meaning / constraint | Mutability |
|---|---|---:|---|---|
| `schemaVersion` | literal `1` | yes | candidate version | immutable |
| `attemptId` | string (opaque) | yes | unique attempt identity | immutable |
| `taskId` | string | yes | must reference an existing ProductionTask | immutable |
| `attemptNo` | positive integer ≥1 | yes | 1..n monotonic per task; unique `(taskId, attemptNo)`; never reused | immutable |
| `createdBy` | `ActorRef` | yes (R2 candidate) | actor originating this attempt; for a retry it is the actor of the explicit retry decision (authentication/permission is not decided here) | immutable |
| `retryOfAttemptId` | string | optional (R2 candidate) | if set, must reference an earlier SUCCEEDED attempt of this task that has a CandidateRejection; at most one TaskAttempt may have this value; records the separate retry decision. **R3:** the retry idempotency lookup key is `('retry', taskId, retryOfAttemptId)` and precedes expectedRevision/current-attempt checks. Never set on the original attempt. | immutable after create |
| `createdAt` | `IsoInstant` | yes | creation time | immutable |
| `status` | `AttemptStatus` | yes | see §4 | guarded transitions only |
| `workerId` | string | conditional | worker which executes/executed this attempt | set by claim; immutable after terminal |
| `lease` | `{owner: string; expiresAt: IsoInstant; fencingToken: integer}` | optional | HDR lease; detailed lease semantics are for D-08 | updated only per future lease rules; immutable after terminal |
| `startedAt`; `finishedAt` | `IsoInstant` | conditional | actual start/end times | set once per state transition |
| `error` | `AttemptError` | conditional | present for FAILED (and may explain UNKNOWN/cancel) | immutable once terminal |
| `rendererVersion` | string | conditional/optional | the renderer/revision identifier used (HDR) | fixed at start; immutable after terminal |
| `cost` | `CostRecord` | optional | normalized spend estimate/actual (HDR; D-20 detail later) | append/update only predates acceptance freeze |
| `outputRef` | `ArtifactRef` | conditional | produced output; required for SUCCEEDED in this candidate; must agree with hash | immutable after set / terminal |

**Candidate AttemptStatus:** `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN` (unchanged; **no ACCEPTED / REJECTED attempt state**).

- `SUCCEEDED` means a technical output/candidate exists; **it is not acceptance**. A successful attempt may later be accepted by D-09's gate, but an Accepted result is a different object. A rejection is a separate `CandidateRejection` record; it does not mutate this terminal attempt.
- `UNKNOWN` is a non-terminal **manual reconciliation hold** for ambiguous provider/execution outcomes; it is not success and does not auto-retry. D-07 defines the eventual reconciliation/manual resolution. (D-07/D-08 will add the full requestId/reconciliation and lease/fencing semantics; this candidate only reserves complete fields.)
- `attemptNo` identifies retries: a retry is a **new attempt** (attemptNo+1) of the same task. There is no “reset same attempt to PENDING”. R2 adds the explicit link `retryOfAttemptId` so a retry of a rejected SUCCEEDED candidate is distinguishable and idempotent.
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
| R2 rejection link | CandidateRejection.attemptId must point to a SUCCEEDED attempt of the same task; at most one rejection per attempt; rejection is append-only and creates no Attempt/Accepted |
| R2 retry link | retryOfAttemptId (if present) must reference a SUCCEEDED attempt of the same task that has a CandidateRejection; at most one TaskAttempt per retryOfAttemptId; no automatic retry |

## 6. State machines (candidate)

### 6.1 ProductionTask

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> AWAITING_ACCEPTANCE: current SUCCEEDED, no rejection for it
    AWAITING_ACCEPTANCE --> OPEN: reject candidate record (no new Attempt)
    AWAITING_ACCEPTANCE --> ACCEPTED: create AcceptedTaskResult (D-09; same transaction)
    OPEN --> CANCELED
    AWAITING_ACCEPTANCE --> CANCELED
    ACCEPTED --> [*]
    CANCELED --> [*]
```

| From → to | Guard (candidate) | Caller/owner |
|---|---|---|
| — → `OPEN` | validated create; `createdBy`, goal/input refs valid | business store |
| `OPEN` → `AWAITING_ACCEPTANCE` | the current (highest attemptNo) attempt is `SUCCEEDED` and **has no CandidateRejection for it** (and no accepted); presented as candidate | business transition (future D-09) |
| `AWAITING_ACCEPTANCE` → `OPEN` | explicit human rejection: append a `CandidateRejection` for the current SUCCEEDED attempt; atomically move Task to OPEN; **no new Attempt created** (rejection ≠ retry decision) | future D-09 decision path |
| `AWAITING_ACCEPTANCE` → `ACCEPTED` | QC PASS + named acceptance (D-09) **and** AcceptedTaskResult inserted atomically | future D-09 gate |
| `OPEN`/`AWAITING_ACCEPTANCE` → `CANCELED` | cancellation allowed before acceptance; reason/audit recorded | authorized business action |
| `ACCEPTED`, `CANCELED` | terminal in this candidate model — no outgoing transition | — |

- A queue `done` event cannot make a task `AWAITING_ACCEPTANCE` or `ACCEPTED`; only the business transition rules (and future D-09) may.
- A `FAILED` attempt leaves task non-terminal (`OPEN` candidate); retry uses a new attempt. A `SUCCEEDED` attempt alone is **not** `ACCEPTED`.
- An `OPEN` task whose current SUCCEEDED attempt has a rejection record has **no new hint** until an explicit retry creates a new attempt: Reconcile returns `REJECTED_AWAITING_RETRY_DECISION` (see `04` §1.3). This is not a new TaskStatus: it is a derived Task+Attempt+rejection condition.
- An explicit retry `retryRejectedCandidate` (R2-02) creates **only** the next TaskAttempt with `attemptNo+1`, status `PENDING`, `createdBy`, `retryOfAttemptId=old succeeded attempt`; Task stays `OPEN`. The new attempt is current because it has the highest attemptNo; Reconcile may then return `DISPATCH_HINT`. No TaskStatus value named RETRYING is introduced.
- **R3 replay precedence:** the transition-guard sentences above apply **only when no matching idempotent result exists**. Both reject and retry first look up their operation-scoped key (reject `(taskId, attemptId)`; retry `(taskId, retryOfAttemptId)`) and return the stored result for a consistent replay before checking Task status, current-attempt status, or `expectedRevision`; a same-key conflict returns `IDEMPOTENCY_CONFLICT` without changing state. See §6.4 and `04` §1.2.1.
- `AWAITING_ACCEPTANCE` and the four-state TaskStatus vocabulary are R1 **candidate recommendations for H-B01**; they are not approved. R0's `EXPIRED` state was removed in R1 as a redundant state (see `09` R1-03; `08` covers R1→R2). `deadlineAt` is only a candidate attribute and is evaluated by an explicit guard if an expiry policy is later approved; it never auto-creates a state in Batch B.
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

## 6.3 R2 rejected-candidate lifecycle (candidate; no new TaskStatus)

```text
AWAITING_ACCEPTANCE + current SUCCEEDED attempt + no accepted
        │ explicit rejectCurrentCandidate(actor, reason) — append-only, idempotent
        ▼
OPEN + current SUCCEEDED attempt (unchanged) + CandidateRejection record
        │ Reconcile → REJECTED_AWAITING_RETRY_DECISION (no hint, no acceptance re-entry)
        │
        │ explicit retryRejectedCandidate(actor) — separate action; only from rejected SUCCEEDED attempt
        ▼
OPEN + new TaskAttempt (attemptNo+1, PENDING, retryOfAttemptId=old SUCCEEDED, createdBy=actor)
        │ this new attempt is current (highest attemptNo)
        ├─ Reconcile → DISPATCH_HINT(new taskId:attemptNo) → possible execution
        └─ new attempt SUCCEEDED (no rejection for the new attempt)
                 → OPEN → AWAITING_ACCEPTANCE (fresh, independent acceptance; old rejection not reused)
```

| Rule | Candidate invariant |
|---|---|
| Rejection does not mutate old result | The SUCCEEDED TaskAttempt stays byte/value-unchanged; its terminal state is immutable |
| Rejection is recorded, not just a Task.status change | Append one CandidateRejection for that attempt; unique per attempt; record survives retry |
| Rejection alone | No new TaskAttempt is created; Reconcile yields no hint, no re-entry to acceptance, and no accepted |
| Explicit retry | Separate `retryRejectedCandidate` operation requires a prior rejection for the current SUCCEEDED attempt; creates exactly one new `PENDING` attempt via single business-store transaction |
| Numbering | New attemptNo = prior maximum attemptNo + 1; old attemptNo never reused |
| Current attempt | Highest `attemptNo` is current; if old SUCCEEDED and a newer attempt exists, only the newer attempt is considered for Reconcile |
| Retry failure | No new TaskStatus is set; transaction failure rolls back creation (no orphan new attempt) and leaves OPEN+rejected candidate; no hint; retry may be attempted again by explicit request |
| Repeat reject/retry | Reject repeats return existing CandidateRejection; retry repeats return existing new attempt by `retryOfAttemptId`; no duplicate record/attempt and no repeated state change |
| New success | A later SUCCEEDED attempt uses its own independent acceptance path; the earlier rejection applies only to the earlier attempt and does not reuse/deny the new candidate |
| No infinite retry | Rejection alone never starts a loop; each retry is an explicit, audited action with a new attempt; no automatic retry policy is defined here (future D-08) |

### 6.4 R3 — idempotent replay precedence (no new field/state/aggregate)

R3 clarifies **order**, not the R2 model. There is no new TaskStatus/field; existing records are the idempotency result:

| Operation | Operation-scoped key (domain key) | Original result returned on a matching replay |
|---|---|---|
| reject | `("reject", taskId, attemptId)` | existing `CandidateRejection` for that attempt |
| retry | `("retry", taskId, retryOfAttemptId)` | existing `TaskAttempt` with that `retryOfAttemptId` |

Required order:
1. Query the durable result for the operation-scoped idempotency key **before** expectedRevision, Task.status, current-attempt or other business guards.
2. If found, compare canonical request fields except `expectedRevision`: reject compares operation/taskId/attemptId/rejectedBy actor/reason; retry compares operation/taskId/retryOfAttemptId/createdBy actor.
3. Matching → return the stored result; no write, no extra record/attempt, no revision/timestamp change, no queue hint.
4. Same key but conflicting request fields → `IDEMPOTENCY_CONFLICT`; do not overwrite the original and do not apply any write.
5. Only when no result exists → check `expectedRevision` and normal business preconditions.
6. All pass → execute in one business-Store transaction, re-checking the idempotency key and guards at write time: reject atomically appends CandidateRejection + Task OPEN; retry atomically inserts the one new PENDING attempt (`attemptNo=max+1`, retryOfAttemptId, createdBy); Task stays OPEN. If the write-time re-check finds a result, return it/conflict as steps 2–4, not a duplicate.

`expectedRevision` is a **precondition** and is excluded from the replay fingerprint. A replay using the original revision (after the Task revision has since advanced and status/current attempt no longer permits a fresh operation) returns the original result, not `STALE_REVISION`. A request with the same key but changed semantic fields conflicts; unchanged semantic fields with a different revision value is still a replay. Lookup/compare/write must be protected by one atomic unit (or atomic compare-and-insert); a separate read followed by an unchecked write is insufficient. Atomicity is a contract-level requirement only: Batch B does not claim multi-worker concurrency/lease/fencing/exactly-once proof.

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
11. **R2 rejection/retry:** CandidateRejection is append-only and creates no Attempt/Accepted; one rejection per attempt. `retryOfAttemptId` is unique per source attempt. Retry requires a separate explicit operation; `Reconcile` neither creates attempts nor converts a rejection into acceptance. An attempt's successful result with no rejection for that attempt can enter acceptance even if an older attempt was rejected.
12. **R3 replay order:** idempotency key lookup precedes expectedRevision/business-state/current-attempt guards; a matching replay returns the existing CandidateRejection/TaskAttempt without write; a same-key field conflict returns IDEMPOTENCY_CONFLICT without overwrite; only a no-result request checks guards then executes atomically with a write-time key recheck. `expectedRevision` is not part of the replay fingerprint.

## 8. How this supplies VAL-07–10 (not proof of them)

| Later validation | Batch B input used | Not claimed yet |
|---|---|---|
| VAL-07 O-07 outbox / idempotency / requestId | `(taskId, attemptNo)` identity, unique attempt numbering, `requestId` context/outbox hint location design, unknown hold semantics | outbox atomicity, actual duplicate suppression, requestId reconciliation |
| VAL-08 lease / fencing / retry / dead-letter | `lease` shape, terminal immutability, no re-use of attemptNo, retry = new attempt, UNKNOWN state | lease ownership, monotonic fencing enforcement, stale-worker rejection, retry/backoff/dead-letter |
| VAL-09 acceptance boundary | AcceptedTaskResult fields/qc/acceptedBy/unique task+attempt; task state `AWAITING_ACCEPTANCE → ACCEPTED` candidate; R2 rejection record | **who may accept (VAL-09/D-09 decision, not a VAL-06 blocker)**; QC gate, rejection/retry workflow, actual acceptance implementation |
| VAL-10 partial recovery | TaskAttempt/outputRef artifact identity and immutable inputRefs/hash; task-level ledger | item-level recovery granularity, partial success semantics/recovery implementation |

All the above are candidate fields for review. HDR responsibilities stay unchanged; any proposal that would alter them must be rejected or brought to Human.

## 9. Candidate open design questions (not silently decided)

- R1-03 recommendation for H-B01: the four-state TaskStatus above; `EXPIRED` is not a TaskStatus (time condition/guard only). `AWAITING_ACCEPTANCE` remains candidate (not approved). R2 adds **no TaskStatus**: rejection is an append-only record + derived Reconcile condition; its record shape/retry action are candidate design details for review, not an approved business rule.
- R1-04: record immutability is a candidate data rule; **business revoke/replace/supersession is not decided here and is outside Batch B scope**. `AcceptedTaskResult` has no revocation/supersession schema or transition in this candidate. R2 rejection/retry does not decide that question and does not reuse an acceptance for a new attempt.
- `UNKNOWN` is a candidate TaskAttempt state only (recommended); it is not a TaskStatus and D-07 still owns reconciliation mechanics.
- `deadlineAt` is an optional time attribute; automatic expiry is not implemented or required in Batch B.
- Exact semantics of `workerId` vs lease.owner under takeover (defer D-08; candidate field shape only).
- Multi-worker concurrent claim/lease/fencing correctness is explicitly **not verified by Batch B** (VAL-07/VAL-08).
- Field names/types (e.g. `goal` vs `objective`, `cost` shape, `priority` integer) are technical design choices for review, not Human strategic decisions unless they change D-06 duties.
