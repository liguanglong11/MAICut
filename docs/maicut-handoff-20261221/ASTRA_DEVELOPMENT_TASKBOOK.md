# MAICut · Astra 总开发任务书（同设备接手）

**快照**：2026-12-21（Asia/Shanghai）
**依据**：`README.md`、`FINAL_PRD.md`、`HISTORY_INDEX.md`、`FAILURES_AND_DECISIONS.md`、`ACCESS_VERIFICATION.md`
**重要**：这份任务书是**接手说明与待授权候选**，不是新的开发授权，也不是 Human acceptance。当前没有可自动开始的“新开发队列”。

## 0. 你的位置和职责

- Astra 与 DeepSeek R1/Harness 在同一台 `MacBook-Pro.local` 上，共享本项目目录（用户声明的同设备前提）。
- DeepSeek 的职责：项目考古、证据核验、历史整理、最终 PRD；**Astra 的职责：直接读取原始资料、独立接管开发/验证、提出修正**。
- ChatGPT：项目总统筹、产品/技术负责人、独立审查方。Human：唯一最终授权。
- 你不是未经审查的“事实接受者”：本交接文档可以被你纠正。

## 1. 第一小时：接手核验（先不要改代码）

在 `/Users/wang/projects/maicut` 执行并记录：

```bash
cd /Users/wang/projects/maicut
pwd -P
git rev-parse --show-toplevel
git branch --show-current
git rev-parse HEAD
git status --short | awk '{print substr($0,1,2)}' | sort | uniq -c
npm test
npm run typecheck
```

2026-12-21 的交接快照应为：

- branch `experiment-14-video-intelligence-integration-20261221`，HEAD `614902d2b5e65e6cb015ec7c5df8cc59c94e22d3`；
- `2 M`：`handoff/current.md`、`handoff/latest.json`；创建本目录前 `81 ??`（file-level 420）；加本目录 8 文件后 `82 ??`（file-level 428）。
- `npm test` 535 passed / 2 skipped；typecheck exit 0（本轮实际重跑，2026-12-21 23:11）。
- 如果你看到的分支、差异条目数或测试数量不一致，都**如实记录**，不要为了对齐改数据。

然后读 3 个原文（不要只看本摘要）：`experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md`、`state/current.json`、`handoff/current.md`。

### 必须承认的当前冲突（先报告，不要消掉）

1. `workbench_status`/`handoff/latest.json` 说 Round19 已 publication `4bd742c6…` verified=true；但 `state/rounds/MAICut-20261221-19.json` 仍是 `publication=null` / `status_history=[]`，且该轮 3 个 state/handoff 文件未提交。**不能默认它已 HARNESS_REPORTED。**
2. `state/current.json` 的 `technical_state` 到了 E14，但 `task_status`、`risks`、`blockers` 仍停在 2026-12-18 的 G1 模板。
3. 15/17/18 轮有 `publication=verified` 但没有 `HARNESS_REPORTED` 状态历史（有各自 note）；28/32 轮有 HARNESS_REPORTED。
4. 全项目无 `CHATGPT_REVIEWED` / 无 `HUMAN_ACCEPTED`；6 条 review 仍 pending Human confirmation。
5. `docs/PROJECT.md`/`docs/开发计划.md` 是旧版本（12-14 / 12-03），不是现状；README 的 451 测试旧数字不能引用为当前。
6. 你（Astra）对本机文件的直接读取**尚未由 Harness 独立验证**：repo 是 `drwx------ wang staff`，只有同 uid 才可读。请立即按 ACCESS_VERIFICATION 的探测项自行验证身份/可读性；失败要记录。

## 2. 硬边界（在得到新授权前）

- 不修改 `main`；不 merge、不创建 PR/tag；不擅自发布。
- 不改 MAICut 产品代码；不擅自新增功能；不扩大授权范围。
- Pake CLI / PicGo / 自建旧连接已正式废止；不得重新启用或安排研究/开发。
- 不引入未授权云服务、SaaS、多用户、复杂分布式架构。
- 不购买/充值/订阅/调用付费服务，不擅自使用新模型；不代替 Human 登录/填密码/验证码。
- 不删/覆盖用户数据；不 reset/clean；不动原 81 个既有 untracked 条目（加本目录 8 文档后 82 条目）、2 个 tracked modified。
- 不关闭/删除 Findings；不把 `SELF_REVIEW_PASS`、GPT review 或 Human 口头意见自动当作 `HUMAN_ACCEPTED`。
- Workbench 的 CHATGPT_REVIEWED/HUMAN_ACCEPTED 只能由 Human 通过对应命令设置；不要调用或伪造。

**当前没有新开发授权**：G1-T3 只有占位（无 acceptance）；BATCH-T1 只是 deferred；E14 之后没有新的授权决定。
`state/decisions.jsonl` 的 19 条 Human decisions 是最新授权边界，先逐条读原文。

## 3. 需要先做的不是“写更多文档”

- 先写一份**接手回执**：你实际读了哪些文件（路径+行号/commit）、哪些读不了、哪些地方与你的 PRD 理解冲突、你建议的更正。
- 将更正写入 `CORRECTIONS.md` 的追加表（见 §5）；不要改原文/不要删历史。
- 如果没有授权，到此为止；不要开始生产/改代码。

## 4. 若 ChatGPT/Human 之后给出新授权：候选任务（不是既定任务）

**候选 1（产品价值最高，待授权）**：Stage 1 真实批量视频生产端到端验证。
- 用 ≥3 个真实文档，从新建→脚本→素材/模板→ingest/结构→渲染→批量任务→审核修改→导出，走通完整链路；
- 记录：成功率、端到端耗时、失败类型、重试/恢复、输出与归档一致性、手动操作成本；
- 以 540p/30fps 为默认验证；不要用 mock 或单张 contact sheet 作为唯一证据。
- 具体批量数 N、时间门槛、成功/接受阈值需 ChatGPT 任务书和 Human 授权（当前 UNKNOWN）。

**候选 2（E14 收尾，待授权，不要默认开工）**：
1. 决定 `MAICUT_INGEST_SHOT_ANALYSIS` / `MAICUT_INGEST_SILENT_FALLBACK` / `MAICUT_INGEST_TAIL_FIX` 三个 env 开关是否转为默认；
2. 将 `Document.structure.shots` 与真实 shot ID、method/confidence、versioned analysis source 统一；
3. Scene 只在有标注基准之后再集成；
4. 缺陷 detect→fix→recheck 的 HTTP API + 回滚/副作用；
5. 长视频、更多帧率/编码的隔离验证；
6. 修静音 fallback 丢音乐音轨；包括人工/盲评验证。

**不要默认下一步 = G1-T3 或 BATCH-T1**：G1-T3 无正式范围/验收（只有占位）；BATCH-T1 只是依赖 G1-T3 的 deferred。需要 ChatGPT 明确任务书和 Human 授权。

## 5. 双向校验与纠错协议（强制）

你可以且应该挑战本交接：

- 位置：`docs/maicut-handoff-20261221/CORRECTIONS.md`（追加，不改旧行）。
- 每条至少包含：日期、Astra、被质疑的 claim/路径、反证（原文件路径:行号 或 `git show`/sha256）、影响、状态（proposed/confirmed/rejected/unresolved）、需要谁裁定。
- 不覆盖原始报告或 state；只加纠正条目。分类：已证实一致 / 工作台过期 / 错误 / 证据不足（UNKNOWN）/需 Human。
- 在 Workbench 里做新工作仍需独立 round（build→publish→review）；不要把本目录当正式 Round 记录。

## 6. 必须直接读取的原始资料（不能只看本摘要）

- `docs/maicut-handoff-20261221/README.md` → 本目录其他文件
- `state/current.json`、`state/plan.json`、`state/decisions.jsonl`、`state/findings.jsonl`、`state/rounds/MAICut-20261221-19.json`
- `handoff/current.md`、`handoff/rounds/MAICut-20261221-19/{handoff.md,L1.md,L2.md,L3.json}`
- `experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md`；E13/E10 及被 E14 引用的报告
- `src/schema/document.ts`、`src/ingest/video.ts`、`src/ingest/silent-video.ts`、`src/analysis/shots.ts`、`src/server/render.ts`、`src/server/store.ts`、`src/server/output.ts`、`src/assets/store.ts`
- 测试：`src/server/render.test.ts`、`src/analysis/shots.test.ts`、`src/ingest/silent-video.test.ts`、`src/schema/structure.test.ts`
- 历史审计：`audits/20261221_video_dna_archaeology/README.md`、`AUDIT_REPORT.md`、`CAPABILITY_MATRIX.md`
- 旧文档只能作历史：`docs/PROJECT.md`（2026-12-14）、`docs/开发计划.md`（2026-12-03）

## 7. 交接完成/进入开发的条件

- 你已实际证明能读取以上文件（写出实际路径、hash 或失败原因）。
- 你已记录上面 6 个冲突的独立观察（接受/不同意/UNKNOWN 都可，但要证据）。
- 当前 PRD 与原始代码/报告无未解释冲突（有冲突写 `CORRECTIONS.md`）。
- ChatGPT/Human 给出正式任务授权/验收标准后，才可进入实现。
- **完成标准不是“生成了很多文档”，而是 Astra 能直接理解并接管项目、能检查原文、能自主提出有证据的修正。**
