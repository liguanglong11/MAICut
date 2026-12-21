# MAICut 历史成果索引（2026-12-21 快照）

> 本文件是**证据地图**，不是历史原文的替代。用表中的路径直接读原始报告、交付物、JSON 和视频。
> `SELF_REVIEW_PASS` 是 Harness 内部自审，不是 ChatGPT independent review，更不是 Human acceptance。
> 当前 `state/rounds/*.json` 共 32 个 Round；`state/decisions.jsonl` 19 条；`state/findings.jsonl` 21 条。

## 1. 当前轮次/状态快览

- Latest: `MAICut-20261221-19` · commit `614902d…` · base `b77d6b6…` · `workbench_status` 显示 publication `4bd742c6…` verified=true。
- 但 `state/rounds/MAICut-20261221-19.json` 仍是 `publication=null`、`status_history=[]`（见 `README.md` 冲突 1）。
- 28/32 rounds 的 status_history 含 `HARNESS_REPORTED`；15、17、18、19 的空（15/17/18 有 publication.verified，且 `publication_note` 写明此前 readback failed，后续 status verified；19 连 publication 都只在 latest.json）。
- 6 条 pending_human_confirmation review：17-03 (FAIL), 17-04 (PASS), 20-04/05/06 (PASS_WITH_FINDINGS), 20-08 (PASS_WITH_FINDINGS)。**没有任何 CHATGPT_REVIEWED 或 HUMAN_ACCEPTED 状态。**
- `state/current.json` r36 的 `technical_state` 已到 E14，但 `task_status`、`blockers`、`risks` 仍为 12-18 的 G1 骨架。

## 2. Workbench Round → 事实索引

| Round | 主题 | 固定提交 | 状态/备注 |
|---|---|---|---:|
| MAICut-20261217-02 | 正式 Workbench 记忆重建（历史 state 缺失） | caa46e4 | HARNESS_REPORTED |
| MAICut-20261217-03 | G1-T2 P1-1 首审对象 | cc4c94f | HARNESS_REPORTED；R-01 FAIL pending |
| MAICut-20261217-04 | P1-1 F-01/F-02 remediation | 84e15ad | HARNESS_REPORTED；R-01 PASS pending（元数据已审计修复） |
| MAICut-20261218-01 | Initial Alignment（assessment） | 84e15ad | HARNESS_REPORTED |
| MAICut-20261220-01 | EXPERIMENT-01《雨林之上》30s SUP（Harness-only） | 1f87bbb | HARNESS_REPORTED；内容质量未过（E02 review） |
| MAICut-20261220-02 | EXPERIMENT-02 万宁 SUP 双平台（33.8s / 61.8s） | fd4db81 | HARNESS_REPORTED；技术样片，内容质量 FAIL |
| MAICut-20261220-03 | EXPERIMENT-02 补充审查（对标/方法论） | f5515d7 | HARNESS_REPORTED |
| MAICut-20261220-04 | EXPERIMENT-03 内容竞争力探索 | 5eae9d5 | HARNESS_REPORTED；PASS_WITH_FINDINGS pending；PARTIAL/INCONCLUSIVE |
| MAICut-20261220-05 | E03 补充：同赛道视频/概念修订 | e0d6220 | HARNESS_REPORTED；PENDING review |
| MAICut-20261220-06 | E03 XHS 第二轮尝试 | 7f3cc3a | HARNESS_REPORTED；XHS BLOCKED |
| MAICut-20261220-07 | E03 ChatGPT Review 正式记录 | de0c781 | HARNESS_REPORTED（record only） |
| MAICut-20261220-08 | E04 跨场景方案设计（5 场景） | 9077d11 | HARNESS_REPORTED；R-01 PWF pending |
| MAICut-20261220-09 | E04 Round08 review resolution（设计） | 5eb132f | HARNESS_REPORTED |
| MAICut-20261221-01 | E4-A 首次实际制作（LUMA 25s+15s，Harness-only） | d599190 | HARNESS_REPORTED；MP4 漏 git 的打包错误 |
| MAICut-20261221-02 | E4-A corrected delivery | 135760a | HARNESS_REPORTED |
| MAICut-20261221-03 | E4-A 转场反馈复盘 | 44d36a2 | HARNESS_REPORTED |
| MAICut-20261221-04 | E4-A Visual Technology Lab | df27bae | HARNESS_REPORTED |
| MAICut-20261221-05 | Visual Technology Lab corrected delivery | cc55629 | HARNESS_REPORTED |
| MAICut-20261221-06 | E4-A 结构化 realism | 98f7359 | HARNESS_REPORTED |
| MAICut-20261221-07 | E4-A geometry lock | 05c5db2 | HARNESS_REPORTED |
| MAICut-20261221-08 | E4-A AI3D MyBuild / 8 directions | f829877 | HARNESS_REPORTED |
| MAICut-20261221-09 | EXPERIMENT-05 AI环境+原3D+Agent自动化 | 7da6d76 | HARNESS_REPORTED |
| MAICut-20261221-10 | EXPERIMENT-06 Professional Creative | 32d126e | HARNESS_REPORTED |
| MAICut-20261221-11 | Video DNA 考古审计 | f84c865 | HARNESS_REPORTED |
| MAICut-20261221-12 | EXPERIMENT-07 Content Intelligence | 367bf31 | HARNESS_REPORTED |
| MAICut-20261221-13 | EXPERIMENT-08 Validation | e4799dd | HARNESS_REPORTED |
| MAICut-20261221-14 | EXPERIMENT-09 Benchmark | c52b9aa | HARNESS_REPORTED |
| MAICut-20261221-15 | EXPERIMENT-10 Video Intelligence Foundation | ceb0ac8 | publication.verified but **no HARNESS_REPORTED status**（note: readback issues then verified） |
| MAICut-20261221-16 | EXPERIMENT-11 Visual Intelligence/Ingest Recovery | 0670d15 | HARNESS_REPORTED |
| MAICut-20261221-17 | EXPERIMENT-12 Director Intelligence | 6c674fd | publication.verified but **no HARNESS_REPORTED status**（note: readback） |
| MAICut-20261221-18 | EXPERIMENT-13 Structure Editing | 9de1054 | publication.verified but **no HARNESS_REPORTED status**（note: readback） |
| MAICut-20261221-19 | EXPERIMENT-14 Integration | 614902d | **status_history=[], publication=null in round file; latest.json 显示 4bd742c6… verified**；文件未提交 |

> 每个 Round 的完整 record 在 `state/rounds/<round>.json`，报告在 `handoff/rounds/<round>/{L1.md,L2.md,L3.json,handoff.md}`（latest 版本可能部分未提交；先看实际文件与 `state`）。

## 3. E1–E14 原始报告与交付索引

| Exp | 入口报告/目录 | 核心结论（简版） | 证据状态 |
|---|---|---|---|
| E01 | `experiments/EXPERIMENT-01/EXPERIMENT-01-REPORT.md` + `DELIVERABLES/` | 30.000s 1080×1920 SUP 概念片；公开 Pexels 素材混剪，不是现场真实记录；无 AI 图像；仅技术样片 | Harness 自审；内容质量未过 |
| E02 | `experiments/EXPERIMENT-02/DELIVERABLES/MAICUT_EXPERIMENT-02_REPORT.md` | 抖音33.8s + 小红书61.8s 双平台、配音、发布策略；无真实万宁素材/商家确认，自标“示意非实景” | 技术样片；内容质量 FAIL（见 E02-REVIEW-01） |
| E02-REVIEW-01 | `experiments/EXPERIMENT-02-REVIEW-01/00_REVIEW_SUMMARY.md` | 未实际看对标→内容 FAIL；大字复述、无现场声、AI 广告腔；提出 G0–G5 新方法 | review/diagnostic |
| E03 | `experiments/EXPERIMENT-03/00_EXPERIMENT_SUMMARY.md` 等 | 内容竞争力研究；PARTIAL/INCONCLUSIVE；XHS BLOCKED；没有制作新视频 | 5 项 P2 findings OPEN（重复 15 条） |
| E04 | `experiments/EXPERIMENT-04/README.md` + 子目录 | 跨场景方案设计；评分/门禁；E4-A Harness-only 实作多条路线（产品广告/视觉技术）；自审 UNRESOLVED；非产品原生 | design/自审/多个 corrected；未获 Human接受 |
| E05 | `experiments/EXPERIMENT-05/e5a_ai_env_video_automation/README.md` | AI 环境 + 原 GLB 3D + 2.5D；原3D保真最佳；2.5D 失真；非自动全流程 | Harness-only，未验证 |
| E06 | `experiments/EXPERIMENT-06/e6_professional_creative/README.md` | 专业方法→shot/schema/QA 的对照；自评但不代表专业审美通过；无盲评 | 自审 |
| E07 | `experiments/EXPERIMENT-07/e7_content_intelligence/README.md` | 恢复旧方法论/111 DNA审计；A/B/C 同源6s视频；无盲评 | 自审 |
| E08 | `experiments/EXPERIMENT-08/e8_content_intelligence_validation/README.md` | 本地 cut 检测 8/8（同一样本调参）；C2 亮度 +15%；仍无独立验证 | 自审 |
| E09 | `experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/README.md` | 26条 benchmark；8条 holdout F1 .730/.682；外部视觉模型单次盲读；SUP 素材 BLOCKED | 自审；非泛化 |
| E10 | `experiments/EXPERIMENT-10/e10_video_intelligence/E10_REPORT.md` | R8 到 .821/.809；合成 test≤.68；运镜标定；评价器校准；部分 blocked | 自审 |
| E11 | `experiments/EXPERIMENT-11/e11_visual_ingest_recovery/E11_REPORT.md` | 4 视觉语义路线均不可靠；ingest tail 修复 583→750帧；listDocs speechSegments | 自审；候选 env |
| E12 | `experiments/EXPERIMENT-12/e12_director_intelligence/E12_REPORT.md` | CLIP 摄影标签 33.3% 淘汰；3客观缺陷修订；无盲评 | 自审 |
| E13 | `experiments/EXPERIMENT-13/e13_structure_editing/E13_REPORT.md` | Document.structure optional；silent fallback；场景 CLIP 小样本（不可称能力） | 自审 |
| E14 | `experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md` | HTTP 5类 ingest 201、时长保留、shots 7/4/2/4/4、/api/docs 分离；Scene/修复闭环未接；env 未默认 | **2026-12-21 fresh 535 tests**；SELF_REVIEW_PASS |

另：`audits/20261221_video_dna_archaeology/` 是 Video DNA 能力考古（旧 Coze/旧 DNA 111条 vs 当前）；`README.md` 与 `AUDIT_REPORT.md` 是入口。它说明当前产品里 Video DNA 能力“基本丢失”；不要与 E07 的 content intelligence 混为一谈。

## 4. 关键原始文件/路径

- 决策原始记录：`state/decisions.jsonl`（19 条）；findings：`state/findings.jsonl`（21 条，15 open / 4 addressed / 2 withdrawn）
- 当前状态：`state/current.json`（r36）、`state/plan.json`（r4）；`state/rounds/*.json`（32）
- 最新 handoff：`handoff/current.md`、`handoff/rounds/MAICut-20261221-19/handoff.md`、`handoff/rounds/MAICut-20261221-19/L3.json`
- 关键代码：`src/analysis/shots.ts`、`src/ingest/video.ts`、`src/schema/document.ts`、`src/server/render.ts`、`src/server/store.ts`、`src/server/output.ts`
- 关键测试：`src/server/render.test.ts`、`src/analysis/shots.test.ts`、`src/ingest/silent-video.test.ts`、`src/schema/structure.test.ts`、`src/assets/store.test.ts`
- E14 实测：`experiments/EXPERIMENT-14/e14_integration/qa/E14_e2e_summary.json`、`.../evidence/e2e/`、`.../E14_REPORT.md`

## 5. 使用提醒

- 这里的“结论简版”是整理，不是证据原文；引用时请写原始路径 + 行号/提交/SHA。
- E01–E13 大都是 **Harness-only** 实验，不是 MAICut 产品原生能力；不能用它证明 Stage1 产品能力。
- “SELF_REVIEW_PASS” 不等于 ChatGPT 独立审查；`prompt`、quoted review、Human decisions 也要分开看。
- 有 15 个 open findings 与 E03 的五个问题相关（样本偏差、D2v2、评论推断、盲测阈值、媒体独立验证）。它们没有被关闭。
