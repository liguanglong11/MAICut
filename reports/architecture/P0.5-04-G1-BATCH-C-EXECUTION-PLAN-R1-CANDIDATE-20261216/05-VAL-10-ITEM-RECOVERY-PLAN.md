# 05 — G1-VAL-10 / D-10 — Item-Granularity Recovery Plan (R1 CANDIDATE)

**R1 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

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

## 2. R1-07 — explicit Batch container + three independent Items (NOT three assumed ProductionTasks)

R0's shorthand implied each Item was a separate ProductionTask. R1 **withdraws that unproven assumption**: accepted Batch B's TaskAttempt belongs to ProductionTask, but D-10 does not establish that every Item is a ProductionTask. This is a candidate test-only design choice for review, not an approved production model and not a replacement for D-06/D-10.

### 2.1 R1 candidate test model — `Batch` container and `Item` A/B/C

Candidate test-only structures (names/shape are not approved production Schema):

- **`Batch` container:** `batchId`, ordered `itemIds = [A,B,C]`, creation metadata. One container; there is no third "batch attempt" that reruns all items.
- **`Item` record (one per A/B/C):** `itemId`, `batchId`, `kind` (`shot` / `document`), `state` (candidate: PENDING/RUNNING/SUCCEEDED/FAILED/CANCELED/UNKNOWN; never ACCEPTED-as-attempt-state), `currentAttemptNo`, `attemptIds`/attempt links, `outputRef`+`hash` when output exists, optional `acceptedItemResultId`, `recoveryRecordIds`, declared dependency references.
- **`ItemAttempt`:** `itemId`, `attemptId`, `attemptNo`, state, candidate lease/fencing, outputRef/hash/error, attempt provenance. Each Item owns its own attempt lineage.
- **Item acceptance:** only the D-09 valid QC + authorized Human acceptance path can accept an item's candidate output; acceptance is item-level and separate from technical success.
- **`ItemRecoveryRecord` (append-only):** `recoveryId`, `batchId`, `itemId`, trigger/reason, source occurred-at UTC, optional failed attempt/attemptNo, target attempt/attemptNo, requestedBy, outcome. Retry/recovery entries only reference their item's attempts and are never shared across items.
- **`BatchSummary` (derived view):** total items, accepted items, failed/pending items, duplicates (must be 0), missing (must be 0), overall `partial_success`/completion state. It is derived from Item states, not an independent source of truth and not a claim that all items succeeded.
- **Dependency declarations (candidate):** entries such as `{batchId,itemId:'C',dependsOn:['B'],reason}`. A failed dependency must explicitly mark affected items (`C affected/blocked`); an undeclared/unknown dependency triggers fail-safe recovery handling (no silent retry/assumed independence). No stable production dependency-graph schema is approved here.

The **Item is the primary recovery granularity**. That is independent from whether an implementation chooses a particular storage object. An implementation that used three separate ProductionTask objects would be a different design choice; it must first document the equivalence for item state↔attempt, item acceptance hash↔AcceptedTaskResult, batch summary counting, recovery/dependency mapping, and be reviewed before use. R1 does not use/assume it.

### 2.2 No-production claim

- These are test-only validation models; no production object adds/renames schema, no `Batch` or `Item` production aggregate is approved by this document.
- Everything remains subject to VAL-08+VAL-09 PASS and H-06; dependencies unchanged.

## 3. Positive / negative / fault coverage (details in `06`)

R0 V10-01..14 are retained (wording aligned to this Batch/Item model, same intent); R1 adds V10-15..20 for the container/Item design, recovery records, summary derivation and dependency/equivalence gates.

| Group | Case IDs | Focus |
|---|---|---|
| N=3 baseline / partial success | V10-01, 02, 03 | all success; B fails → only B retry; 2 accepted/1 failed; partial summary |
| Only failed item retried | V10-04, 05, 06, 11 | item A/C calls/hashes unchanged; new ItemAttempt for B only; B success converges; dead-letter manual recovery |
| Accepted result protection | V10-04, 08, 13, 14 | A/C accepted hash unchanged; accepted protected after retry/restart/recovery |
| Restart / persistence | V10-07, 08 | temp store reload after simulated stop; A/C results persist; B recoverable |
| Duplicate recovery | V10-07, 12, 14 | repeat recovery idempotent; no duplicate ItemAttempt/Accepted; no lost item |
| Dependencies / affected items | V10-09, 10 | declared dependent C flagged affected; undeclared dependency fail-safe; A unaffected |
| Summary correctness | V10-03, 06, 12 | 2 accepted/1 failed, then 3 accepted; no miscount/duplicate/missing |
| **R1 Batch container/Item model** | **V10-15..20** | batch container + 3 independent Items; Item state/attempt/output/recovery; summary derived; dependency declaration; no implicit ProductionTask per Item; equivalence gate |

Mandatory invariants: in N=3/B-fails, A and C renderer call counts do not increase; only B gets a new ItemAttempt; A/C accepted output hashes are unchanged; partial summary reports exactly 2 accepted/1 failed/0 duplicate/0 missing; after simulated stop/restart local successes remain visible; B failure is retryable or dead-lettered with a manual recovery entry.

## 4. Test environment / evidence requirements (planned, not run)

- Test-only batch runner + fake renderer (call count only); synthetic 3-item fixtures within the Batch container; temp `MAICUT_DATA`, Node 20.19.5, existing Vitest/Zod/tsx; no new dependency, no real render/assets/Provider/network. No actual production worker process killed.
- **P** file reload and **R** controlled interleaving are simulation only: never claim real DB durability/crash recovery/concurrency. Test model boundary no implicit ProductionTask equivalence.
- Evidence: per-Item/attempt/output/acceptance snapshots and hashes, renderer call counter per Item, ItemRecoveryRecords, dependency declarations, batch summary values, reload log, environment/commands.

## 5. Exit criteria and stop rules

- PASS only if all original VAL-10 pass criteria and reviewed R1 additions pass; otherwise FAIL. Fail if one failure triggers whole-batch rerun, accepted item hash changes, local results lost after restart, accepted item retried, summary counts wrong, dependency unidentifiable.
- **Cannot execute before VAL-08 PASS and VAL-09 PASS.** Any predecessor FAIL/BLOCKED → VAL-10 BLOCKED. H-06 and test-only harness authorization required.
- Stop/report if a failure forces whole-batch rerun, an accepted item changes, local results lost, accepted item retried, summary wrong, declared dependency unknown, or evidence cannot separate P/R from real production claims; or if the Batch/Item candidate model is rejected and no reviewed test model remains. Do not substitute “three ProductionTask” silently.
- No execution/harness/code created; all cases NOT RUN.
