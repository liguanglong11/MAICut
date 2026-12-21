# MAICut 项目知识入口 — 同设备总交接

快照日期：2026-12-21（Asia/Shanghai）
仓库真实路径：`/Users/wang/projects/maicut`
本目录：`docs/maicut-handoff-20261221/`

> **2026-12-21 23:30 补记**：Round19 publication `4bd742c6…` verified=true 已确认；已把 publication 写入 `state/rounds/MAICut-20261221-19.json`，并提交 Round19 handoff 与本节交接文档。下文快照中关于 Round19 publication=null / 未提交的表述是当时历史，已被此补记解决；其余 81 条未跟踪不要清理。
>
> 本目录是**项目知识入口与判读**，不是原始项目资料的替代品。原代码、视频、素材、实验原始数据、审核原文和 Workbench Round 记录仍在原位置保留。遇到冲突时，先读原文件/原提交，再按 `CORRECTIONS.md` 记录，不要静默选择一个来源。

## 30 秒状态

- 产品目标：**本地优先的 Mac / Windows 批量视频剪辑工具**；当前阶段 **Stage 1 批量剪辑 MVP**；首要目标是**真实批量视频生产可用**，不是文档/测试数量。
- 当前工作分支：`experiment-14-video-intelligence-integration-20261221`
- 当前 HEAD：`614902d2b5e65e6cb015ec7c5df8cc59c94e22d3`
- 工作区状态：2 个 tracked modified（`handoff/current.md`、`handoff/latest.json`）；创建本目录前 `git status` 为 **81 个 untracked 状态条目**（file-level 420）。本轮新增本目录的 8 个文档后 `git status` 为 82 个 untracked 条目（file-level 428）。不得清理或重置。
- 当前正式代码基线（Workbench context）：`614902d…`，base `b77d6b6…`；`main` 仍为报告线 `fc2f7c1f…`，不是源码基线。
- 当前 Workbench：plan r4 / current r36；latest 显示 Round `MAICut-20261221-19`，publication `4bd742c6…`（`workbench_status` 显示 verified=true）。
- 最近 fresh 验证（2026-12-21 23:11）：`npm test` **535 passed / 2 skipped**（87 passed files / 1 skipped）；`npm run typecheck` exit 0。
- 已解决（23:30 补记）：Round19 的 publication 已写入 `state/rounds/MAICut-20261221-19.json`（4bd742c6… verified=true）；其 handoff 文件、`state/tasks/...19.md` 已提交。`status_history` 仍为空（与 Round18 相同）。`current.technical_state` 已是 E14，但 `task_status`、`risks`、`blockers` 仍是 2026-12-18 的 G1 骨架。详见下节。
- 没有 `CHATGPT_REVIEWED`、没有 `HUMAN_ACCEPTED`（全 32 个 round 的 Workbench 状态均为 HARNESS_REPORTED 或未标记；6 条 review 仍 `pending_human_confirmation`）。

## 从这里开始（按目的）

| 你要做什么 | 读哪份 |
|---|---|
| 了解最终产品需求、边界和验收 | [FINAL_PRD.md](FINAL_PRD.md) |
| 了解当前真实架构/调用链和代码入口 | [CURRENT_ARCHITECTURE.md](CURRENT_ARCHITECTURE.md) |
| 追溯 E1–E14 历史、轮次、证据路径 | [HISTORY_INDEX.md](HISTORY_INDEX.md) |
| 避免重复踩坑 / 看已确认决策 | [FAILURES_AND_DECISIONS.md](FAILURES_AND_DECISIONS.md) |
| 作为 Astra 接手下一步工作 | [ASTRA_DEVELOPMENT_TASKBOOK.md](ASTRA_DEVELOPMENT_TASKBOOK.md) |
| 看同设备、路径、GitHub/Workbench 可访问性证据 | [ACCESS_VERIFICATION.md](ACCESS_VERIFICATION.md) |
| 提出或处理对交接资料的修正 | [CORRECTIONS.md](CORRECTIONS.md) |

## 权威顺序（发生冲突时）

1. **原始仓库事实**：commit 对象、`git show`、真实源文件、真实测试输出、实验原始结果与原始视频/SHA。
2. **正式 Workbench 原始记录**：`state/rounds/*.json`、`state/reviews/`、`state/decisions.jsonl`、`state/findings.jsonl` 与已发布 handoff；但注意下面的已知状态冲突。
3. **可追溯实验报告**：`experiments/EXPERIMENT-*/...` 与 `audits/...`（它们多标 `SELF_REVIEW_PASS`，不是 GPT 或 Human 的通过）。
4. **本交接目录的整理/PRD**：是导航与解释，可被 Astra 纠正。
5. **历史文档**：`docs/PROJECT.md` 最后更新 2026-12-14；`docs/开发计划.md` 为 2026-12-03 记录版。它们已是历史文档，不能当 12-21 的现状。

## 当前已知状态冲突（不要替它们选一个）

1. **Round19 publication 记录（23:30 补记已解决）**：`workbench_status`/`handoff/latest.json` 显示 Round19 publication `4bd742c6…`、verified=true；23:30 已将同一 publication 写回 round19 record 并提交 handoff。`status_history` 仍为空，与 Round18 相同。
2. **Workbench current 骨架过时**：`current.technical_state` / `next_action` 是 E14 内容，但 `current_phase=G1`、`current_milestone=G1-M2`、`task_status` 仍为 G1-T1..T3/BATCH-T1，`risks`/`blockers` 仍是 2026-12-18 的 G1 风险。不要把它当成 E1–E14 的正式任务台账。
3. **其他 Round 状态缺口**：`MAICut-20261221-15/17/18` 的 publication verified=true 但 `status_history` 为空（它们记录了 `publication_note`）；28 个 round 有 HARNESS_REPORTED，4 个没有。以原 record 为准，不要自行补写。
4. **未提交工作区**：2 tracked modified + 原 81 个 untracked 条目（本轮新增本目录 8 文档后 82 条目），包括 Round19 handoff；任何清理/恢复都可能破坏证据，先别碰。
5. **历史记忆缺口**：2026-12-17 前的 Workbench 正式 state/handoff 没有恢复，当前 state 是授权重建；更早 review/acceptance 不可证明。
6. **Astra 直接访问尚未独立验证**：仅确认仓库对当前用户 `wang` 可读；没找到 Astra 的本机进程/账号入口（详见 ACCESS_VERIFICATION）。这是**待确认项**，不是已通过的访问。
7. **文档滞后**：根 README / `docs/PROJECT.md` 的当前状态仍是 12-14「451 测试全绿」等，未覆盖 E1–E14 和当前 535 tests；不要引用其数字当现状。

## 必须直接读取的原始文件（不能只看摘要）

- 当前 schema 与接口：`src/schema/document.ts`、`src/ingest/video.ts`、`src/analysis/shots.ts`、`src/server/http.ts`、`src/server/render.ts`、`src/server/store.ts`、`src/server/output.ts`、`src/assets/store.ts`
- 当前测试：`src/server/render.test.ts`、`src/analysis/shots.test.ts`、`src/ingest/silent-video.test.ts`、`src/schema/structure.test.ts`、`src/assets/store.test.ts`、`src/server/output.test.ts`
- E14 原始报告：`experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md`（以及同目录 `qa/`、`evidence/e2e/`）
- E13/E10 等被引用的原始报告：`experiments/EXPERIMENT-13/e13_structure_editing/E13_REPORT.md`、`experiments/EXPERIMENT-10/e10_video_intelligence/E10_REPORT.md`
- 历史 Video DNA 审计：`audits/20261221_video_dna_archaeology/README.md`、`AUDIT_REPORT.md`、`CAPABILITY_MATRIX.md`
- Workbench：`state/current.json`、`state/rounds/MAICut-20261221-19.json`、`state/rounds/MAICut-20261217-04.json`、`state/decisions.jsonl`、`state/findings.jsonl`、`handoff/current.md`、`handoff/rounds/MAICut-20261221-19/handoff.md`
- 历史产品文档（仅历史，不是现状）：`docs/PROJECT.md`、`docs/开发计划.md`

## 读法与纠错

- 本目录所有 summary 都是可错的“解读层”。**原始证据 > 本目录 summary**。
- 如果 Astra 发现冲突：只追加到 `CORRECTIONS.md`，给出原文件路径/行号/commit 与证据；不要覆盖原始文件。
- 本轮没有为交接复制源码、视频、素材或报告；只建立了索引、PRD、任务书和核对记录。
- 本轮不修改产品代码和授权边界；所有新的开发授权仍需 ChatGPT/Human。
