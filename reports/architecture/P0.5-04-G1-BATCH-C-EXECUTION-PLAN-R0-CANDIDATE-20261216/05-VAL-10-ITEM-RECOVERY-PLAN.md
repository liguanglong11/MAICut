# 05 — G1-VAL-10 / D-10 — Item-Granularity Recovery Plan

**R0 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~460–479)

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

## 2. Candidate model / fixture (test-only review proposal)

- The batch is composed of **N=3 independent item keys** (A, B, C); each item is represented in the accepted Batch B ProductionTask/TaskAttempt/AcceptedTaskResult model (one item task has its own attempt/status/result). A candidate batch group/read model may link item tasks by a test-only `batchId`/`itemKey`; **no new production object or schema is claimed approved**.
- A candidate read-only `partialSummary` derived from item states: e.g. `partial_success` = at least one accepted item and at least one failed/pending item; counts of accepted/failed/succeeded/duplicates/missing. It is a derived view, not a new source of truth.
- A test-only dependency declaration is allowed (for example `C depends on B's output`): an item whose input depends on a failed item must be explicitly flagged affected; no silent "retry it as if unaffected". The original requirement explicitly requires such affected items be declared. No stable dependency-graph schema is approved by this plan.
- Fake renderer counts calls only; no real video rendering/assets/Provider. Failure injection on B's render is deterministic/controlled.

## 3. Positive / negative / fault coverage (details in `06` §5)

| Group | Case IDs | Focus |
|---|---|---|
| N=3 baseline / partial success | V10-01, 02, 03 | all success baseline; B fails → 2 accepted/1 failed; partial summary exact (0 duplicate/0 missing) |
| Only failed item retried | V10-04, 05, 06, 11 | new Attempt only for B; A/C calls/hashes unchanged; B success converges; dead-letter after retry exhaustion |
| Accepted result protection | V10-04, 08, 13, 14 | A/C accepted hash unchanged; accepted full result protected after retry/restart/recovery |
| Restart / persistence | V10-07, 08 | reload temp file store after simulated kill; A/C accepted local state persists; B state recoverable |
| Duplicate recovery | V10-07, 12, 14 | repeat retry/recovery idempotent; no duplicate Attempt/Accepted; no lost item |
| Dependencies / affected items | V10-09, 10 | declared dependent C marked affected; undeclared dependency fails safe; no silent retry; A unaffected |
| Summary correctness | V10-03, 06, 12 | 2 accepted/1 failed, then 3 accepted after B success; no miscount, duplicate, missing |

Full expected-state / permitted-write / forbidden-write / evidence fields for V10-01..14 are in `06` §5.

Mandatory invariants: in N=3/B-fails scenario A and C renderer call counts do not increase; only B receives a new Attempt for an explicit retry; A/C accepted output hashes remain unchanged; partial summary reports exactly 2 accepted/1 failed with 0 duplicate/0 missing; after simulated stop/restart local successes remain visible; failed item can be retried or dead-lettered with a manual recovery entry.

## 4. Test environment / evidence requirements (planned, not run)

- Test-only batch runner + fake renderer (call count only); synthetic 3-item fixtures; temp `MAICUT_DATA`, existing Vitest/Zod/Node 20.19.5 tools; no real render, production assets, Provider, network or dependency change. No actual child process kill of a production worker; test-only stop/restart simulation or child process is permitted only after authorization.
- **Class P** (file-backed reload) and **R** (controlled interleaving) are not proof of real database durability, real crash recovery or production concurrency. Any "restart/durability" claim is limited to the tested reference store; this must appear in any future report.
- Evidence: renderer call counters per item, item Task/Attempt/Accepted snapshots and hashes, partial summary values, dependency declaration, retry/dead-letter entries, restart log and environment/commands.

## 5. Exit criteria and stop rules

- PASS only if every original VAL-10 pass criterion is met for the N=3 scenario and the full matrix, with no original fail trigger. Otherwise FAIL.
- **Cannot execute before VAL-08 PASS and VAL-09 PASS.** Any FAIL/BLOCKED in those makes VAL-10 BLOCKED. H-06 Batch C and its own test-only harness authorization also required.
- Stop/report if a failure forces whole-batch rerun, an accepted item hash/result changes, local results are lost after restart, an accepted item is retried, summary counts wrong, affected dependency cannot be declared, or evidence cannot separate P/R from real production claims.
- No execution or implementation is authorized by this document; all V10 cases remain NOT RUN.
