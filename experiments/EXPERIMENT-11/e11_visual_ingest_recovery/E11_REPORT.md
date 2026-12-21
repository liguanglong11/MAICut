# EXPERIMENT-11 · Visual Intelligence & Product Ingest Recovery

**2026-12-21 · 分支 `experiment-11-visual-intelligence-ingest-recovery-20261221`**  
**最终状态：SELF_REVIEW_PASS（Harness 内部）**；`HARNESS_REPORTED` 需本轮 Workbench 发布。无付费、未改 main、未覆盖旧 DNA。  
继承 E05–E10 与审计11：旧 111 DNA 不是 ground truth；E10 真实标签只有 8 条且来自制作记录；R8 真实 F1 .821/.809；E10 片尾截断/ASR 句当镜头问题本轮给出隔离修复候选。

## 0. 先说结论

**视觉语义终于“真跑起来了”，但离“看懂”还很远。** 四条路线都做了实际推理：CLIP 零样本主体 4/6（折叠台灯 2 镜都误判成耳机充电盒）、SmolVLM2-500M 6 镜里 0 镜说出 lamp（4 次答“LUMA”、1 次 Phone、1 次 Toilet）、SmolVLM2-256M 中文乱码、moondream2 把灯说成“exercise wheel”且每次 321–382 秒、外部 modlens 幻觉出“一加/ONEPLUS 耳机充电盒”。**没有一个模型能可靠识别折叠/暗调的产品镜头。**

**有真实进展的部分**：①CLIP 的置信度可用来判断“我不知道”——`lamp_mass ≥ 0.5` 的 4 镜全部判对，另外 2 镜概率只有 .018/.032，可以拒答；②SmolVLM2 在两帧对比时主动说出了 “green lamp…white base”（多帧上下文有帮助）；③**Ingest 修复候选**让 E10 真实的 25s ingest 文档从 **583 帧/19.433s → 750 帧/25.000s**，补回 lead 13 帧 + tail 154 帧，字幕数不变；④`listDocs` 把 `speechSegments` 与 `shots` 分开，ASR 句数不再被报成镜头数。

## 1. E10 收尾

- E10 Round15 **已经发布验证**：`workbench_status` 显示 latest handoff commit `ceb0ac8`，handoff @ `20733ffd`（verified=true）；本地 `state/rounds/MAICut-20261221-15.json` 的 publication 已补写，`handoff/latest.json` 与 `publication.json` 同提交。
- E10 本地提交 `a023471` 已推送成功；随后记录发布的提交 `b69305d` 由于网络失败尚未推送（会在收尾时重试）。旧 `round08 diff.patch` **没有删除/修改**，哈希一致。

## 2. 视觉语义：四条路线实际运行

环境：Apple M1 (arm64)、8 核、8GB RAM、约 88GB 空闲；DSH Python 3.12（无 torch），模型推理用 `/tmp/e04g_torch39` 的 Python3.9 + torch 2.8 + transformers 4.57；`huggingface.co` 超时，改用 **hf-mirror.com** 下载（CLIP ViT-B/32 596MB、SmolVLM2-256M ~1GB、SmolVLM2-500M ~1.9GB、moondream2 ~3.6GB）；**没有付费**。

测试集：E04 25s LUMA 广告按作者分镜的 6 个镜头（authoring record，非独立人工标注），每镜取中点全分辨率帧（1024px 宽），问题覆盖主体/场景/景别/描述/双帧变化。

| 路线 | 实际结果 | 速度 | 失败/备注 |
|---|---|---|---|
| **A. CLIP zero-shot**（ViT-B/32） | 主体 4/6 对（2 镜折叠灯→headphone case，高置信 .864/.864）；场景 4/6；景别粗测 3/6 | 一次性加载，约 <1s/6帧 | 置信度不表示正确：错的两镜 lamp_mass .018/.032；阈值≥.5 时接受 4/6、全对（拒绝 2 镜） |
| **B. SmolVLM2-500M** | 6 镜“主要对象”0/6 说 lamp（“LUMA”×4、Phone、Toilet）；双帧对比时说出 “green lamp with a white base” | 17–26 s/问答；双帧 60 s | 被画面文字带偏；中文提示乱码（256M 也乱），英文较稳；无法当事实 |
| **B2. SmolVLM2-256M** | 英文泛泛（“white and brown circular object on a green background”）；中文乱码 | 8–22 s/问答 | 细节不足 |
| **C. moondream2**（1.86B） | caption: “white portable exercise device, resembling a pizza cutter…”; query: “portable exercise wheel” | **321.4s / 382.4s** | 8GB CPU 不可用；错误 |
| **D. 外部 modlens vision bridge** | 把折叠灯叫成“白色圆形耳机充电盒”，并幻觉“一加/ONEPLUS”品牌 | 一次调用 | 正文“夜，有时候很长。”识别正确；对象/品牌幻觉 |
| **E. 多模型协作（CLIP+SmolVLM）** | CLIP 对折叠灯说不确定（lamp_mass .018/.032）→ 问 SmolVLM “is it a lamp?”，两镜都答 **No**——两模型一致地错 | — | **共同错 ≠ 对**；必须留“无法判断”，不能投票定真 |

**可以说的“看懂”**：对于“灯是展开/亮着的”4 个镜头，CLIP 能以高置信给出 desk lamp（4/4 接受者正确）；对于折叠/暗光镜头，系统不能识别，应该**主动拒答**而不是自信误判。场景 `dark studio product photo` 4/6 正确；景别只有 3/6；没有可靠主体描述。

**多帧理解**：仅一次双帧对比实验（SmolVLM2-500M），输出“第一帧绿色灯白色底座、第二帧白色灯绿色底座”——提到了 lamp/base/颜色，但具体颜色归属未必准确，不能当验证通过。**单帧不能证明运镜**这一点仍坚持。

## 3. 镜头 / 场景 / 语音 数据对象与多模态时间轴

E10 数据模型保留：Frame / Shot / EditBoundary / Transition / ASRSentence / SpeechSegment / SubtitleSegment / AudioEvent 是不同对象。E10 已量化：E04 25s → 画面镜 7、ASR 句 7；E02 小红书 → 画面镜 14、ASR 句 22、作者剪辑镜 8；三者互不相等——**不能互换**。

**E11 的修复**：
- `src/server/store.ts` 的 `listDocs()` / `trashSummary()` 新增 `speechSegments`（kind=talking 的 composite 数），**`shots` 只统计非 talking 的 composite**（目前没有视觉镜头分析写入时为 0）。这样“ASR 句子数量作为镜头数”的数据结构错误被移除。
- 全量 `npx vitest run`：**84 passed | 1 skipped；529 passed | 2 skipped**；`tsc --noEmit` 无错。

**未完成**：把视觉镜头（E10 的 R8 结果）真正写入 Document 的 shot 层、以及 OCR/字幕位置/说话人/音效事件的多模态时间轴；仍未有产品内实现。时间轴保留原始时间戳、来源、置信度、算法版本的字段设计见 E10 记录，本轮未新增 schema。

## 4. Ingest 片尾丢失修复候选（隔离）

**问题**：`assembleVideoDocument` 把时间线做成“每句时长之和”，没有片头静音和最后一句之后的原片 → E04 25s 文档止于 19.433s，尾丢 5.567s。

**候选实现**：`src/ingest/timeline-preserve.ts` 的 `preserveFullDuration(doc)`：
- 计算 `firstStart`（首句 source 起点）→ 在时间线开头补 `lead` 原片段（sourceInSec=0）并整体平移已有 items；
- 末尾补 `tail`（从 source duration 倒推的 sourceInSec）与对应原声音频项；
- 不改 ASR 句界、字幕、已有 audio；
- 在 `src/ingest/video.ts` 的 `ingestVideo` 中用环境变量 **`MAICUT_INGEST_TAIL_FIX=1`** 启用（候选，非默认）。

**端到端验证**（E10 真实 `doc_1.json`，25s E04 广告，30fps）：
- before: 583 帧 / 19.433s → **after: 750 帧 / 25.000s**；
- lead 13 帧 (0.433s)，tail 154 帧 (5.133s)，字幕仍 7 条。

**测试**：`src/ingest/preserve-tail.test.ts` 3 条（总帧数=原片、lead 平移、不改字幕数）；`src/ingest/video.test.ts` 11 条仍通过；全量 529 passed。

**限制**：无口播/静音视频仍会被现行 `ingestVideo` 以 NO_SPEECH 拒绝（**未修**）；本修复只补时长的 lead/tail，不改变“一句一 talking”的旧结构；未在真实产品/默认路径启用。

## 5. 冲突与低置信度处理

- 规则草案：当主体概率质量 <0.5（如 CLIP 的 lamp_mass 0.018/0.032）→ 标 `unknown/needs_review`，不出结论；多模型冲突（如 CLIP lamp vs VLM no-lamp）→ 保留双方原文+置信度、触发人工复核，不投票取多数。
- 实测反例：CLIP 和 SmolVLM 在折叠灯上**同错**；这说明“多模型投票”会放大共同偏差。需要独立方法论、人工标签、可视化证据（如放大/去字/多视角）才能区分。
- 没有独立人工评价者；本轮所有“正确率”都是对照 E04 作者分镜的粗略判断，不是 blind 或 human ground truth。

## 6. 与 E10 结论的关系

**保留**：R8 切点路线（E10 真实 F1 .821/.809）仍是当前最佳；E10 的合成基准、运镜标定、评价器校准、片尾截断量化、以及“无盲评/真实标签仅8条”的限制全部保留。  
**推进/推翻**：E10 说“视觉语义被外部依赖阻塞”→ 本轮通过 hf-mirror 下载并实际运行了 CLIP/SmolVLM/moondream/modlens；结果证明**能够运行，但不可靠**。E10 Round15 的发布阻塞也已解决（verified 20733ffd）。

## 7. 能力矩阵（E11 状态）

| 能力 | 状态 | 证据/边界 |
|---|---|---|
| 片尾/片头时长保真修复候选 | **IMPLEMENTED_AND_VERIFIED** | 583→750帧，tests 529 pass；仅环境变量启用，未合并 |
| ASR句数≠镜头数（listDocs） | **IMPLEMENTED_AND_VERIFIED** | speechSegments新增；shots 只计非talking；全量测试 |
| 切点检测 R8（E10 遗产） | **IMPLEMENTED_AND_VERIFIED**（E10） | 真实 F1 .821/.809；合成 test ≤.68；本轮未重跑 |
| CLIP 零样本主体（4/6；阈值接受4/4） | **PARTIALLY_SUPPORTED** | 折叠灯2镜失败；单一视频6帧小样本 |
| CLIP 场景（4/6） | **PARTIALLY_SUPPORTED** | 折叠灯2镜误判 restaurant table |
| CLIP 景别（3/6）/ 风格 | **PARTIALLY_SUPPORTED** | 粗测；不可靠 |
| SmolVLM2-500M 描述/问答 | **EXPERIMENTAL** | 读字多，对象0/6；双帧有 lamp 提及 |
| moondream2 / modlens / modlens-256M | **EXPERIMENTAL（失败案例）** | 速度/幻觉/乱码，产品不可用 |
| 多帧语义变化 | **EXPERIMENTAL** | 1 次双帧测试，无 ground truth |
| 无口播/静音视频可分析 | **NOT_IMPLEMENTED** | ingest 仍抛 NO_SPEECH |
| OCR/字幕位置、说话人、音效事件、场景/序列切分 | **NOT_IMPLEMENTED** | 未做 |
| 多模态时间轴（视觉镜头写入 Document） | **NOT_IMPLEMENTED** | 仅有 E10 独立记录与设计 |
| 人类/独立盲评、真实受众、商业数据 | **BLOCKED_BY_HUMAN_DECISION** | 无外评条件，未获得 |

## 8. 最终 10 问

1. **现在真正能看懂什么？** 对“台灯展开/亮着”的 4 镜能高置信识别为 desk lamp；场景 4/6 为 dark studio；折叠灯 2 镜不能识别（应拒答）；无可靠动作/镜头语言/多帧理解。
2. **已运行 vs 研究原型？** 已运行：CLIP、SmolVLM2-256M/500M、moondream2、外部 modlens；E10 R8；Ingest 修复候选有 tests。研究/未接产品：多模态融合、OCR、场景切分。
3. **最值得继续的视觉路线？** 带拒答的 CLIP 零样本 + 局部/多帧验证，再补 grounding 模型；**单一 500M 以下 VLM 目前不够**。
4. **被淘汰的路線？** moondream2（321–382s/次且错，8GB不可用）；外部 modlens（幻觉品牌/对象）；SmolVLM2-256M（中文乱码）；SmolVLM2-500M 单独当主语识别（0/6）。
5. **ASR句/镜头混淆解决了吗？** **数据结构已分**：listDocs 新增 speechSegments，shots 不再计 talking；**视觉镜头仍未写入 Document**。
6. **片尾丢失修了吗？** **有隔离修复候选**：25s→750帧，tests pass；未默认启用/未合 main。
7. **新技术泛化？** 视觉仅 6 帧/1 视频的粗略测试，**未验证泛化**；E10 的切点 F1 不能代表语义。
8. **冲突如何处理？** 保留原输出+置信度+人工复核；阈值<.5 拒答；发现两模型同错，不能多数投票。
9. **E10 哪些保留/推翻？** 保留：R8、片尾截断、标定/校准边界与无盲评；推翻“语义被外部依赖阻塞”：已实跑四路线但不可靠。
10. **距专业视频理解还差什么？** 可信主体/场景/景别/运镜、多帧/时间理解、独立标注与盲评、产品内多模态时间轴/无口播路径、以及真实业务数据。

## 9. 文件

- `qa/E11_vision_summary.json`、`qa/E11_clip_zeroshot.json`、`qa/E11_smolvlm_500m.json`、`qa/E11_moondream_result.json`、`qa/E11_modlens_result.json`
- `evidence/vision_frames/`、`evidence/E11_vision_reference.json`
- `src/ingest/timeline-preserve.ts`、`src/ingest/preserve-tail.test.ts`、`src/ingest/video.ts`（env gate）、`src/server/store.ts`（speechSegments）
- `qa/E11_ingest_fix_result.json`
- 相关历史证据：E10 全部（`experiments/EXPERIMENT-10/e10_video_intelligence/`）
