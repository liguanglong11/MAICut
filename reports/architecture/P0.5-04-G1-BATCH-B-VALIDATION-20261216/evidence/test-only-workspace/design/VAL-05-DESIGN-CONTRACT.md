# VAL-05 Design Contract — D-05 ownership, state machines and queue-loss boundary

**Batch B execution artifact (test-only research); accepted R3 plan; 2026-12-16 (Asia/Shanghai).**
This is the design record reviewed by V05-DOC-01..05. It implements the accepted R3 design; it is not a production schema and does not claim D-07/D-08 implementation.

## V05-DOC-01 — Ownership matrix (one authoritative owner per concept)

| Concept | Authoritative owner | Allowed writer | Permitted copies / readers | Not the owner / forbidden |
|---|---|---|---|---|
| Business task intent, Goal, InputRefs, priority, `ProductionTask.status` | **MAICUT business store → ProductionTask** | business store command paths only (create/UGC/candidate transition guarded by state+revision) | queue receives opaque `taskId` / `attemptNo` only; read models are copies | queue/job state, worker memory, render job record are not status truth |
| Attempt identity, status, attempt history, evidence | **MAICUT business store → TaskAttempt** | business store: begin/attempt transition; worker reports result through the store command, never direct state mutation | worker sees hint and reads its attempt; logs can copy evidence | queue delivery state is not attempt state; no attempt state from ack/done |
| Approval, QC result, accepted output | **MAICUT business store → AcceptedTaskResult** | only the future D-09 QC + Human acceptance gate (not implemented in Batch B); atomic with task ACCEPTED | read-only copies for reporting; accepted is immutable | queue, worker or automatic QC cannot create Accepted |
| Delivery scheduling / retry wake-up | **D-07 business outbox (future; not in this batch)** | D-07 (future) | queue message is disposable hint delivery only | queue is not durable business truth; no outbox exists in this batch |
| Queue message and ACK/delivery state | **queue/transport layer only** | producer/consumer of transport (may duplicate/lose) | DeliveryHint = `{taskId, attemptNo}` is opaque correlation | never used as Task status or accepted proof; no business record is created from orphan hint |
| Worker liveness / lease | **D-08 lease metadata (future; not validated here)** | future lease owner; candidate lease fields only | may be copied to diagnostic/log | not ProductionTask status and not a substitute for store state |
| Provider request / normalized usage / requestId | **Provider contract boundary + future D-20 call record** | caller supplies requestId; Provider adapter supplies normalized outcome/usage; future D-20 record | providerRef is opaque diagnostic; never a domain id | raw vendor payload/credential is not business state; Batch B does not implement call log/cost gate |
| Source artifact and content hash | **content-addressed artifact store + immutable Task.inputRefs pin** | task creation pins hash; immutable after create | outputRef/artifact reads share sha256; acceptance hash must equal outputRef sha256 | queue payload cannot deliver a new content hash; no implicit re-pin |
| Candidate rejection / explicit retry decision | **business store: Task.candidateRejections + TaskAttempt (retry link)** | business store rejection/retry commands (R2/R3); Human action through D-09 path; no auto retry | Reconcile reads it; audit may copy | queue/ack never appends rejection; rejection does not mutate the SUCCEEDED attempt; retry is a separate command |

**Single truth statement:** ProductionTask, TaskAttempt and AcceptedTaskResult live in the business store; the queue is at-least-once delivery only. No concept has an “either store or queue” truth.

## V05-DOC-02 — Task / Attempt state machines and sequence diagram (guards named)

**ProductionTask status vocabulary (four-state R1 accepted via H-B01):** `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED`. Queue/job values such as `queued`, `rendering`, `done` are not TaskStates. `UNKNOWN` is Attempt-only. `EXPIRED` is not a TaskStatus.

| Edge | Guard (candidate) |
|---|---|
| `— → OPEN` | validated create |
| `OPEN → AWAITING_ACCEPTANCE` | current (highest attemptNo) attempt `SUCCEEDED`, no rejection for it, no accepted result |
| `AWAITING_ACCEPTANCE → OPEN` | append CandidateRejection for current SUCCEEDED attempt + Task OPEN in the same business-store action; no new Attempt |
| `AWAITING_ACCEPTANCE → ACCEPTED` | QC PASS + Human acceptance + AcceptedTaskResult insert/atomic task link (future D-09) |
| `OPEN` or `AWAITING_ACCEPTANCE` → `CANCELED` | authorized cancellation before acceptance; audit reason; accepted cannot be canceled |
| `ACCEPTED`, `CANCELED` | terminal in candidate model; no outgoing transition |
| `OPEN → ACCEPTED` | **not legal**; acceptance must pass through AWAITING_ACCEPTANCE and the D-09 gate |

**TaskAttempt:** `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN`.
`PENDING → RUNNING | CANCELED`; `RUNNING → SUCCEEDED | FAILED | CANCELED | UNKNOWN`; `UNKNOWN → SUCCEEDED | FAILED | CANCELED` (explicit resolution only); terminal attempts immutable. A new attempt is a new record with `attemptNo+1`; there is no reset/reuse. `SUCCEEDED` is technical candidate, **not acceptance**.

```mermaid
sequenceDiagram
    participant C as Business caller
    participant S as Business store (truth)
    participant Q as Queue (hint only)
    participant W as Worker
    participant P as Provider (fake in Batch B)
    C->>S: create ProductionTask (OPEN), revision
    C->>S: begin TaskAttempt (PENDING, attemptNo)
    S->>Q: delivery hint {taskId, attemptNo}
    Q->>W: deliver hint (may lose/duplicate)
    W->>S: validate current attempt, explicit claim → RUNNING
    W->>P: provider request (requestId, timeout)
    P-->>W: success / error / timeout / pending
    W->>S: attempt result SUCCEEDED/FAILED/UNKNOWN
    Note over S: queue ACK/done is NOT accepted
    Note over S: future D-09: QC + Human acceptance → AcceptedTaskResult
```

No arrow writes `AcceptedTaskResult` from worker or queue. `queue done` cannot create AWAITING_ACCEPTANCE or ACCEPTED; only guarded business transitions can. Rejection path: `AWAITING_ACCEPTANCE + current SUCCEEDED` --rejectCurrentCandidate--> `OPEN + CandidateRejection`, then explicit `retryRejectedCandidate` creates new PENDING attempt; Reconcile never re-enters acceptance for the rejected attempt.

## V05-DOC-03 — Crash and queue-loss explanation (D-07 gap explicit)

- **Queue is at-least-once and non-durable** (delivery hint only). If the queue is cleared/deleted, the only lost object is a DeliveryHint; Task, TaskAttempt and AcceptedTaskResult records remain in the business store. No Task/Attempt/accepted record is deleted and no new business status is synthesized from queue presence or absence.
- **Reconcile is a pure read-only decision over business state only.** After queue loss it emits a fresh hint **only** for `OPEN` + current attempt `PENDING` (same taskId:attemptNo), plus acceptance route for un-rejected SUCCEEDED candidate. All other combinations are not dispatched: ACCEPTED→`ALREADY_ACCEPTED`, SUCCEEDED awaiting acceptance→`AWAITING_ACCEPTANCE`, rejected SUCCEEDED→`REJECTED_AWAITING_RETRY_DECISION`, UNKNOWN→`MANUAL_RECONCILIATION`, FAILED/CANCELED→`RETRY_POLICY_REQUIRED`; invalid combinations→`INCONSISTENT`.
- **Blanket re-enqueue of all non-terminal tasks is explicitly rejected.** R1 fixed the original implication: a waiting-success candidate is not re-executed; UNKNOWN is not blind-retried; FAILED needs an explicit retry policy; ACCEPTED is preserved. Reconcile never mutates state.
- **Known gap, not silently filled:** there is no outbox in Batch B. Without D-07, a crash between the business write and a queue emission can leave a valid PENDING attempt with no message until an explicit Reconcile run emits a hint. This is a known gap owned by D-07, not a queue-as-truth premise; Batch B does not claim exactly-once delivery/execution.
- **Queue done ≠ accepted:** an ACK/done is transport-only; it does not write Task/Accepted. The only acceptance path is the future D-09 gate (QC + Human). Queue loss does not lose accepted: accepted is in the store and immutable.
- **Recovery evidence:** V05-POC-01, 05, 06, 10, 11, 12 execute this matrix with an in-memory store and cleared stub queue; all test data is synthetic.

## V05-DOC-04 — Field-write / actor matrix

| Object / field | Mutability | Allowed actor/writer | Forbidden writer |
|---|---|---|---|
| ProductionTask `taskId`, `goal`, `inputRefs`, `createdBy`, `createdAt` | immutable | create command only | worker, queue, random update |
| ProductionTask `status` | guarded | business store transitions (per § V05-DOC-02); acceptance only D-09 transaction | queue, worker direct write, auto retry |
| ProductionTask `priority`, `deadlineAt` | guarded permitted mutation | business command with expectedRevision (candidate field semantics) | immutable fields cannot piggyback; no implicit expiry |
| ProductionTask `revision`, `updatedAt` | system-managed | every accepted business mutation increments revision | direct client-supplied overwrite |
| ProductionTask `acceptedResultId` | conditional (with accepted record) | one atomic D-09 acceptance transaction | accepted flag without record; any other route |
| ProductionTask `candidateRejections` | append-only | rejectCurrentCandidate (adds one record per attempt) | queue, worker, overwrite/delete |
| TaskAttempt `attemptId`, `taskId`, `attemptNo`, `createdBy`, `createdAt`, `retryOfAttemptId` | immutable after creation | attempt creation/rejected-retry command | patch after create |
| TaskAttempt `status` | guarded transitions | worker report via the business command (PENDING→RUNNING; RUNNING→result/UNKNOWN); retry is a new attempt | queue status, direct accepted write |
| TaskAttempt `workerId`, `lease`, `startedAt`, `finishedAt`, `error`, `rendererVersion`, `cost`, `outputRef` | guarded pre-terminal only | the owning command that sets it; terminal attempt immutable | terminal in-place edits, attemptNo reuse |
| AcceptedTaskResult (all fields incl. `qc`, `acceptedBy`, `hash`, `outputRef`) | immutable | D-09 gate atomic append when qc PASS and same-task SUCCEEDED current attempt | worker, queue, after-the-fact mutation; revocation/replacement is not defined in B |
| Queue message / ACK | transport only | producer/consumer; may lose/duplicate | cannot write Task/Attempt/Accepted fields |
| Lease/fencing | future D-08 only | not validated here | not a TaskStatus; not in Batch B |
| Provider raw response/credential | **not a domain field** | adapter-only, no domain/log/copy | domain objects and tests never contain/print credentials or raw vendor objects |

## V05-DOC-05 — Proposal mapping, decisions and waiver boundary

- D-05 requirement: business store owns Task/Attempt/Accepted + approval; queue is scheduling only; queue loss must not lose work; queue done ≠ Accepted. This design makes the business store the sole truth (ownership matrix + invariants), and explicitly confines all queue data to `DeliveryHint`.
- Candidate additions are flagged: four-state task vocabulary (H-B01 accepted by Human 2026-12-16), CandidateRejection + explicit retry and R3 idempotency precedence, extra candidate fields (schemaVersion/revision/resultId etc.), Reconcile decision enum. They are technical candidate field details; no D-05 duty is changed.
- **H-B02** record immutability vs business revocation/replacement is deliberately not decided; no revocation schema/transition is proposed. **H-B04** acceptor-role authority is deferred to VAL-09/D-09.
- No waiver is needed for this document review: Human accepted R3 as final plan and adopted H-B01 in the 2026-12-16 decision record. The six previously recorded DOC conflicts remain recorded gaps; not silently repaired here. No unreviewed architecture assumption is introduced.
- Out-of-batch gaps explicitly listed for the record: D-07 outbox/durability, D-08 lease/fencing, D-09 acceptance implementation, D-10 partial recovery, D-20 call log/cost. A candidate design here is not their implementation or proof.

**Validation traces:** V05-DOC-01..05 and V05-POC-01..12, V05-RJ-01..19. All results are recorded in the Batch B validation report; no PASS is proven by this document alone.
