# 05 — G1-VAL-10 / D-10 — Item-Granularity Recovery Plan (R2 CANDIDATE)

**R2 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~460–479; unchanged)

- **Validation ID / decision:** G1-VAL-10 / D-10 — shot/document item 最小恢复粒度与局部失败恢复.
- **Validation type:** **POC + TEST**.
- **Purpose (original):** “验证以 shot/document item 为最小恢复粒度；批次 partial_success；只重试失败或受影响项，不重做已接受项；局部结果可持久化。”
- **Preconditions (original):** VAL-06 任务/对象模型；**VAL-08 lease/fencing**；**VAL-09 acceptance**；至少可模拟 items 的 test-only batch runner.
- **Method (original):** 隔离 test harness：3 个 item（A/B/C），让 B 的 render 注入失败；统计 renderer 调用次数并留下 per-item Attempt/状态。验证：① 只有 B 被重试，A/C 不重跑；② 被接受项不回滚/输出 hash 不变；③ 设计允许的「受影响项」（依赖 B 的输出，若有）有显式声明；④ 杀进程/重启后 A/C 已有结果仍在，B 仍能恢复；⑤ 汇总状态=partial_success/失败 item 等，输出 2 accepted /1 failed，无重复/漏项。
- **Pass criteria (original, preserved):** N=3、B 失败场景中：成功项 A/C 的 renderer 调用数不增加；只有 B 的新 Attempt/重试被创建；A/C 的 accepted/output hash 保持不变；重启后局部成功仍可查；汇总 `partial_success` 正确（2 成功、1 失败/0 重复 0 漏项）；失败 item 可重试或标死信并有人为恢复入口。
- **Fail triggers (original, preserved):** 一个失败导致全批重跑（成功项调用数增加/输出变化）；局部成功不持久；重启丢结果；重试成功项导致重复 accepted；partial summary 错计；无法识别受影响项。
- **Human acceptance of result:** No — result review; a change to granularity/dependency rules requires Human reopening. **Extra authorization:** yes — test-only batch runner/fake renderer and fault injection.
- **Known original risks (retained):** 旧 batch manifest 与新 TaskAttempt 的映射；重复/漏项。
- **Original HDR requirement:** “N=3 items，1 个失败→只重试失败项；杀进程/重启后结果仍正确；测试 partial summary.”

## 2. R2-02 — Batch container, Item execution state and accepted result are separate facts

R0 assumed each Item was a ProductionTask. R1 withdrew it and described a test-only Batch/Item model. R2 now adds an **explicit test-only mapping candidate** to the accepted Batch B objects and separates technical execution from business acceptance. It is not an approved production architecture.

### 2.1 R2 candidate test model and its mapping to accepted Batch B objects

Candidate test-only structures (not approved production schema; all names are review-pending):

- **`Batch` container:** `batchId`, ordered `itemIds = [A,B,C]`, creation metadata. One container; it has no third "batch attempt" that reruns all items. `Batch` itself is a test-only aggregation; accepted Batch B has no production Batch object.
- **`Item` record (one per A/B/C):** `itemId`, `batchId`, `kind` (`shot`/`document`), **`executionState`** (technical, see 2.2), `currentAttemptNo`, attempt links, `outputRef`/`hash` when output exists, **`acceptedItemResultId`** (a pointer, see 2.2), `recoveryRecordIds`, declared dependency references, and the **test-only mapping fields** below.
- **`ItemAttempt`:** `itemId`, `attemptId`, `attemptNo`, status, lease/fencing fields, outputRef/hash/error/provenance; each Item owns its attempt lineage.
- **`ItemRecoveryRecord` (append-only):** `recoveryId`, `batchId`, `itemId`, trigger/reason, source occurred-at UTC, failed attemptNo, target attemptNo, requestedBy, outcome. It references only its Item's attempts.
- **`BatchSummary` (derived view):** total items, accepted items, failed/pending items, duplicate count, missing count, overall state; derived deterministically from Item technical state plus valid acceptance links (2.3). It is never an independent source of truth.
- **Dependency declarations (candidate):** e.g. `{batchId,itemId:'C',dependsOn:['B'],reason}`. A failed dependency must explicitly mark affected items (`C affected/blocked`); an undeclared/unknown dependency triggers fail-safe recovery (no silent retry/assumed independence). No production dependency-graph schema is approved.

**R2 test-only mapping candidate — review-pending (GAP-10-01):**

| Accepted Batch B object | Candidate mapping for the N=3 test fixture | Cardinality / rule |
|---|---|---|
| `ProductionTask` | each Item maps to **exactly one** `ProductionTask.taskId` (candidate mapping field `taskId`); each of A/B/C is a separate Task for the test only | `Batch 1:N Item`; `Item 1:1 ProductionTask`; no implicit default — this is an expressly proposed test mapping, not a general production rule |
| `TaskAttempt` | each `ItemAttempt.attemptId` is **the same** `TaskAttempt.attemptId` of that Item's task; `attemptNo` must match | `ItemAttempt 1:1 TaskAttempt`; `TaskAttempt N:1 Item`; `TaskAttempt.taskId` must equal the mapped taskId |
| `AcceptedTaskResult` | `acceptedItemResultId` is a foreign key equal to the existing `AcceptedTaskResult.resultId`; the record's `taskId`/`attemptId`/output hash must match; the mapped Task's `acceptedResultId` must agree | `Item 0..1 AcceptedTaskResult`; exists only via valid D-09 acceptance; no accepted result → no pointer; at most one per item/task/attempt as accepted model |
| Batch-level grouping | test-only `batchId → itemIds`/mapping index (no production object change) | `Batch 1:N Item`; no production Batch schema claimed |

**How A/B/C recovery maps:** failure of B affects only B's mapped ProductionTask/TaskAttempt lineage; retry creates a new `TaskAttempt` = new `ItemAttempt` for B only (next attemptNo); A/C Tasks/Attempts/results and their accepted links remain unchanged. The batch summary counts over `itemId → taskId` mapping. This is test aggregation over accepted TaskAttempt/TaskResult records, not a new workflow or production relation.

**Validity condition:** this mapping is **test-only** and does not alter formal D-06/D-10 semantics or production schema. It requires ChatGPT/Human design review. If review cannot accept the mapping without changing the accepted model or adding unapproved architecture, **GAP-10-01 stays OPEN and complete VAL-10 conclusion = BLOCKED**; do not lower D-10 criteria or silently use another mapping.

### 2.2 Technical execution status vs business acceptance (must not be conflated)

- **`Item.executionState`** is the technical execution outcome derived from its mapped TaskAttempt lineage: candidate enum from accepted AttemptStatus (`PENDING|RUNNING|SUCCEEDED|FAILED|CANCELED|UNKNOWN`). **There is no `ACCEPTED` execution state.** `SUCCEEDED` means a technical candidate exists; it never by itself means accepted.
- **`Item.acceptance`** is a separate **derived** property from the D-09 acceptance fact, not an execution state. It is `ACCEPTED` only when the mapped Task's `status == ACCEPTED` and `acceptedResultId` resolves to a valid `AcceptedTaskResult` for that item's task/attempt (with matched output hash/QC and, for this R2 audit model, a valid ACCEPT AcceptanceDecision). Without that valid link it is `UNACCEPTED` (even if executionState is SUCCEEDED).
- **`acceptedItemResultId` semantics:** it is **only a reference** to the existing `AcceptedTaskResult.resultId`; it is never generated from executionState or from `SUCCEEDED`, must equal mapped `Task.acceptedResultId`, and is at most one and immutable. Absence means no acceptance result, not failure. It is not a summary, not a second accepted fact.
- **BatchSummary rule (unique deterministic derivation):**
  - `validAccepted(i)` = `i.acceptedItemResultId` is present **and** resolves to an existing `AcceptedTaskResult` whose `resultId` equals it, `taskId == i.taskId`, valid accepted attempt equals that Item's mapped attempt, output hash equals, QC status valid, and mapped `Task.status == ACCEPTED` (and, if the AcceptanceDecision review candidate is in force, its ACCEPT record links it). Only this predicate increments accepted count.
  - `acceptedCount = count(i in batch with validAccepted(i))`; `failedCount = count(i with executionState == FAILED and not validAccepted(i))`; additional pending/blocked counts are per case; `duplicateCount` counts any accepted-result link referenced more than once (must be 0), and `missingCount` counts expected itemIds with no Item record (must be 0).
  - `BatchSummary` is always recomputed by this single function from Item executionState + valid acceptance association. No `accepted` count may come from `Item.executionState == SUCCEEDED` alone; no independent mutable summary field is a source of truth. For the required N=3 but-B-failed scenario: `partial_success`, 2 accepted, 1 failed, 0 duplicate, 0 missing (then 3 accepted only after a valid D-09 acceptance for B).
- **Not H-B02 policy:** record immutability of AcceptedTaskResult remains as in R1; no revocation/replacement/re-acceptance policy is introduced. H-B02 stays OPEN.

## 3. Positive / negative / fault coverage (details in `06`)

R0 V10-01..14 and R1 V10-15..20 are retained, with **all V10-01..20 expected/allowed/forbidden/evidence rows updated for this R2 separation**. R2 adds V10-21..28 for acceptance-link semantics, summary derivation and mapping/cardinality (all NOT RUN). R1→R2 mapping is `11-R1-R2-CASE-MAP.csv`.

| Group | Case IDs | Focus |
|---|---|---|
| N=3 baseline / partial success | V10-01, 02, 03 | all success with valid accepted links; B fail; 2 accepted/1 failed; partial status |
| Only failed item retried | V10-04, 05, 06, 11 | item A/C calls/hashes unchanged; new ItemAttempt/TaskAttempt for B only; B can retry; dead-letter manual recovery |
| Accepted result protection | V10-04, 08, 13, 14 | A/C accepted links/hashes unchanged; protected after retry/restart/recovery |
| Restart / persistence | V10-07, 08 | temp store reload; A/C results persist; B recoverable |
| Duplicate recovery | V10-07, 12, 14 | repeat recovery idempotent; no duplicate ItemAttempt/Accepted; no lost item |
| Dependencies / affected items | V10-09, 10 | declared C depends on B → C affected/blocked; undeclared → fail-safe; A unaffected |
| Summary correctness | V10-03, 06, 12, 17 | always recompute from Item technical state + valid acceptance links; no summary-as-truth; exact counts |
| R1 Batch container/Item model | V10-15..20 | container/model, Item state/attempt/output/recovery, derived summary, dependencies, no implicit production schema |
| **R2 acceptance vs execution** | **V10-21..28** | SUCCEEDED not accepted; valid accepted link; invalid/dangling link; `acceptedItemResultId` semantics; mapping cardinality; summary deterministic; A/B/C mapping; missing mapping → GAP-10-01 BLOCKED |

Mandatory invariants: in N=3/B-fails, A and C renderer call counts do not increase; only B gets a new ItemAttempt/TaskAttempt; A/C accepted output hashes are unchanged; summary reports exactly 2 accepted/1 failed/0 duplicate/0 missing; after simulated stop/restart local successes remain visible; B failure is retryable or dead-lettered with manual recovery entry.

## 4. Test environment / evidence requirements (planned, not run)

- Test-only batch runner + fake renderer (call count only); synthetic 3-item fixtures within the Batch container; temp `MAICUT_DATA`, Node 20.19.5, existing Vitest/Zod/tsx; no new dependency, no real render/assets/Provider/network. No actual production worker process killed.
- P file reload and R controlled interleaving are simulation only: never claim real DB durability/crash recovery/concurrency. No ProductionTask equality claim: the R2 mapping is an explicitly reviewed test candidate only.
- Evidence per case: Item executionState vs acceptance link snapshots; mapped taskId/attemptId/resultId; accepted hash/QC; renderer call counters; ItemRecoveryRecords; dependency declarations; BatchSummary derivation inputs/outputs; reload log; environment/commands.

## 5. Exit criteria and stop rules

- PASS only if all original VAL-10 pass criteria and reviewed R2 additions pass; otherwise FAIL. Fail if one failure triggers whole-batch rerun, accepted item hash changes, local results lost after restart, accepted item retried, summary counts wrong, dependency unidentifiable, or `SUCCEEDED`/state alone is counted as accepted.
- **Cannot execute before VAL-08 PASS and VAL-09 PASS.** Any predecessor FAIL/BLOCKED → VAL-10 BLOCKED. H-06 and test-only harness authorization required.
- Stop/report if the candidate mapping cannot be reviewed/accepted: **GAP-10-01 remains and complete VAL-10 conclusion BLOCKED**; do not silently revert to "Item=ProductionTask" or lower D-10. Stop if summary is treated as a second truth source or an invalid `acceptedItemResultId` is counted.
- No execution/harness/code created; all cases NOT RUN.
