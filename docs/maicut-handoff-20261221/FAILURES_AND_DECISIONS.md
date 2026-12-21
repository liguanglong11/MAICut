# MAICut 失败经验与技术决策记录（2026-12-21 快照）

> 这是可追溯的失败教训/决策索引，**不是判决书**。原始报告与 `state/decisions.jsonl` 才是原文；若发现本文与原始冲突，请写 `CORRECTIONS.md`。
> 这里“FAIL/未过/不可靠”多来自 Harness 自审或 ChatGPT review 的已有记录；不要把它们当作全部产品的最终结论。

## 1. 最重要的失败教训（按时间）

### 1.1 内容质量（EXPERIMENT-02，2026-12-20）
- `experiments/EXPERIMENT-02-REVIEW-01/00_REVIEW_SUMMARY.md` 结论：**内容质量 FAIL**。
  - 制作期没有真正观看/逐镜拆解高表现对标；只用了 web_search 摘要；项目 16 条旧对标全是抖音知识/财经/科普/情感，无旅游/SUP、无小红书。
  - 未应用项目已有爆款方法论（28 项核验实质使用 0）；直接违背“新片默认不用大字”的硬规则。
  - 大字复述旁白、TTS、无真实人物/地点/事件、无现场声、无用户第一视角；是广告提案，不是平台化用户内容。
  - 技术 QA 通过 != 内容质量通过；“旁白自然”没听过不能给通过。
- 后续新方法（G0–G5，务必作为待验证假设，不是成熟标准）：G0 真实素材闸 → G1 同平台/同赛道对标 → G2 逐镜拆 → G3 真人故事/口播 → G4 540p 盲测 → G5 发布数据。Human 决定（2026-12-20）明确 G0–G5 仅待验证方案。

### 1.2 内容竞争力（EXPERIMENT-03，2026-12-20）
- 最终 **PARTIAL / INCONCLUSIVE**：4支跨赛道抖音 + 4篇旧图文，后补5支同赛道/同目的地抖音；小红书 4个链接全 404/登录墙，站内搜索需登录 → XHS_BLOCKED。
- 5 条 P2 review findings 反复 open：样本代表性有限；D2v2 含未被评论充分支持的要素；评论推断 viewer-task 只是探索；小样本盲测阈值只是 formative；媒体级独立验证不完整。
- 结论：不能把这些样本说成“内容竞争力已验证”。没有新制作视频。
- 出处：`experiments/EXPERIMENT-03/00_EXPERIMENT_SUMMARY.md`、`.../10_SUPPLEMENT_SAME_NICHE_DOUYIN.md`、`state/findings.jsonl` F-0005…F-0019。

### 1.3 E04/E4-A 视觉技术探索（Harness-only）
- 多轮实际试验确认：**需要保持产品几何/身份时，AI重绘不可靠**。原 GLB 3D + AI 空环境 + 手动光/影/相机匹配是更好的候选；2.5D（Depth Anything）会拉伸/玻璃失真，只能 animatic。
- 自评从未变成独立通过：E04 自审仍 UNRESOLVED；无盲评/专业评审。别把自评“好看”当产品能力。
- E4-A-Round21-01 首次交付曾因根 `.gitignore` 忽略 `*.mp4` 导致 MP4 漏进 git/handoff；Round21-02 才 corrected delivery。教训：**交付必须验证真实文件在 commit/handoff 里，不能只信命令成功**。
- 转场反馈（Round21-03）：同布景硬切/相机位移/`smoother` 归零导致突兀；之前静态 contact sheet 没看出 → 自审盲点，需动态/时间检查。
- 出处：`experiments/EXPERIMENT-04/README.md` 及 `e4a_*` 子目录；`state/rounds` 21-01..09。

### 1.4 视频智能泛化（E07–E13）
- E08–E09：cut检测在少量同标签上 F1 .730/.682；E10 的 R8 .821/.809 是 8 条 authoring labels，**不是泛化**；合成 test 上所有路线 ≤.68。
- E09：26条基准含17条无标签；标签来自作者制作记录，非独立复核；不能称泛化通过。
- E10：第一版合成 ground-truth 因为文件比 manifest 短而无效，作废重建；这是“先验真值也要验证”。
- E11：CLIP 主体 4/6、SmolVLM2 0/6、moondream 慢且误判、modlens 幻觉；多视觉语义路线均不可靠。
- E12：CLIP 零样本摄影标签 15 镜仅 33.3%，不适合作为主路线；3个客观缺陷修复不能说成审美/内容提升。
- E13：Scene CLIP 只有8个keyframe、无标注基准；不能称场景切分能力。
- E14 真实 HTTP 第一轮失败：`const doc` 赋值致 500、无音轨前置 NO_AUDIO 422；修复后才 5/5 201；失败证据保留。仍：Scene 未集成、缺陷修复无 HTTP、三个 env 开关未默认、长视频/编码未测、静音 fallback 丢原音轨。
- 出处：各 E08–E14 的 `REPORT.md` 和 `qa/`；`state/rounds` 13..19。

### 1.5 工程/流程教训
- G1-T2 首次 review FAIL：F-01 `runChild.fail()` 只杀 wrapper，detached 的 Remotion/FFmpeg 孙进程仍活；F-02 完成态在归档后才 persist，state 写失败留下未登记 output/archive。后由 `0dc2232…`+`84e15a…`（round04）解决，GPT re-review 原文 PASS。
- `parseReview` 曾把包含 “Previous review…verdict FAIL” 的 PASS 文本误判 FAIL 并生成 F-0003/F-0004（withdrawn）；**原文保留，派生元数据后来以 `repair_history` 审计修复**。教训：派生解析可错，必须保留原文和可回溯修复。
- 2026-12-17 之前历史 Workbench memory 缺失；重建后只能从证据可追溯，不能证明更早的 review/acceptance（见 decisions D-20261217-09）。
- 历史交付上曾出现 PicGo 上传后返回 SUCCESS 但 GitHub 422 无 commit；因此“工具自称成功”不能当作远端写入成功（2026-12-16 publication reports）。
- 旧注释误导：`src/assets/store.ts:8` 仍说复制到 remotion/public/assets，`remotion/scripts/render-document.ts:35` 仍说 remotion/public/vo/；实际是临时 publicDir（P3）。
- 测试数字/文档过时：`docs/PROJECT.md` 12-14 仍写 451 全绿；当前已 535；不要混不同 commit/范围的测试数。

## 2. 已确认的 Human 决策（全 19 条索引；全文在 `state/decisions.jsonl`）

### 2026-12-17（D-20261217-01…09）
1. 唯一仓库 `liguanglong11/MAICut`。
2. ChatGPT 是总筹/产品技术负责人/独立审查方；DSH 是研发执行；Human 保留最终授权。
3. 当前产品目标是实际批量视频生产，不以文档/测试数量代替产品进度。
4. Pake CLI、PicGo、自建旧连接正式废止，不再研究/开发/修复。
5. Project Workbench 唯一正式研发交接机制。
6. 不得擅改 main、merge、PR 或 tag。
7. P1-1 已授权但当时尚未 GPT 独立审查/Human 最终接受。
8. P1-1 完成后必须 Workbench 交接。
9. 历史记忆重建授权；不得伪造 Review/Acceptance/Findings。

### 2026-12-20（D-20261220-01…08）
1. 接受 E02 内容处置：两条成片仅技术样片；内容质量不通过；G0–G5 待验证；不得升级正式工作流。
2. 授权 E03 研究/分析/方案/脚本分镜验证；不授权产品代码、main、付费。
3. E03 必须继承 E01/E02 失败教训、E02-REVIEW-01、爆款研究方法/归因判据；不得默认继承旧成功工作流、成熟参数或爆款公式；可挑战旧硬规则但需理由与授权。
4. E03 不预设成片/题材（不预设 SUP）。
5. 真实性与版权/付费边界：不得编造数据/评论/反馈；不把渲染或自评当质量；不付费；素材须真实授权；非实景素材标注。
6. E03 交接要独立 Workbench Round，HARNESS_REPORTED，等待 ChatGPT review/Human裁定；不得自填 CHATGPT_REVIEWED/HUMAN_ACCEPTED。
7. 正式接受 E03 ChatGPT Independent Review 意见（PASS_WITH_FINDINGS、PARTIAL/INCONCLUSIVE、F-01…F-05 open）；不构成新研发/生产/发布/产品代码授权；正式 Workbench 状态仍等 Human 命令。
8. E04 Round08 F-01/F-02 仅设计修订，不授权 P0/P1/P2 执行。

### 2026-12-21（D-20261221-01…02）
1. E4-A 实际制作授权（Harness-only）：LUMA 虚构广告 25s 16:9 + 15s 9:16；先验证生产方法，不要求全部经当前产品界面；须区分 MAICut 产品原生/产品集成/Harness 外部能力；不发布/不改 main/不扩大产品代码/不付费。
2. E4-A Visual Technology Lab 视觉技术探索授权：同一 LUMA、30–45s 多路线、至少三类路线、自主其他路线、成本/自审/失败如实记录；Harness-only H1；不发布/不改main/不扩大产品代码/不购买充值。

## 3. 当前仍有效的关键决策/约束

- 旧交付体系（Pake/PicGo/旧连接）废止。
- Workbench 是唯一正式研发交接；ChatGPT 独立审查 ≠ Human acceptance。
- Stage1 本地优先；不提前引入云/SaaS/多用户/复杂分布式。
- 默认 540p/30fps；高分辨率需用户明确要求。
- 不修改 main、merge、PR/tag；未经授权不扩 scope。
- 现有 open findings 不能当 addressed；未获 Human acceptance。

## 4. 如何对待“历史技术决策”

- 旧决策只能在 `state/decisions.jsonl` 中的正式 Human decision 或新的正式记录中改；本文件不构成新决策。
- 发现历史决策不再合理 → 写 `CORRECTIONS.md`，说明假设、证据、授权需求；不要默默绕过。
- 已经废弃的经验（大字复述、无真实素材硬出片、无对标宣称爆款、把自评当独立通过、把模型效果当泛化）必须作为后续设计的前置警示。
