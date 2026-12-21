# EXPERIMENT-13 · Video Structure Intelligence & Editing Foundation

**2026-12-21 · 分支 `experiment-13-video-structure-editing-foundation-20261221`**  
**状态：SELF_REVIEW_PASS（Harness 内部）**；HARNESS_REPORTED 待本轮 Workbench 发布。未付费、未改 main、未覆盖旧 DNA。

## 0. 先说做了什么（以及没做什么）

本轮新增了 3 个**实际可运行/可测试**的产品候选，而不是继续扩充报告：

1. **`Document.structure` 可选字段**（`src/schema/document.ts`）：`shots[]`（id/startSec/endSec/keyframe/method/confidence）与 `scenes[]`（id/startSec/endSec/shotIds/method/confidence）。3 条 schema 测试通过；旧文档无 structure 仍通过（向后兼容）。
2. **静音/无口播 Ingest 回退候选** `buildSilentVideoDocument`（`src/ingest/silent-video.ts`）+ 在 `ingestVideo` 中用 **`MAICUT_INGEST_SILENT_FALLBACK=1`** 接入：ASR 返回空时生成一条覆盖全片的 `broll` composite（无字幕），不再抛 NO_SPEECH。单测通过（6s→144 帧）。
3. **Scene 小实验**：CLIP image embedding 余弦相似度，E04 的 6 个同场景镜头 15 对：0.712–0.976（均 .83）；跨场景（E06 S2 空间、E02 小红书户外）12 对：0.426–0.692（均 .576）。按阈值 0.70，相邻序列 `[E04×6, E06S2, E02XHS]` 的切分索引 [6,7] 与构造真值一致。**样本 8 个 keyframe，无标注场景基准 → 只能 EXPERIMENTAL，不能称 Scene Intelligence 已实现。**

全量 `npx vitest run`：**86 files / 533 passed (2 skipped)**；`npx tsc --noEmit` 无错。

**本轮没有做（如实）：** 新的 Shot 检测路线、真实 Scene 标注基准与场景切分、主体运动 vs 摄影机运动分离、产品内多模态时间轴整合、新的 Editing 闭环、8 类视频全量验证、独立人工盲评。

## 1. Shot Intelligence（E10 基线的位置）

E10 已有完整对比（本轮未重跑，继承证据）：
- 合成真值基准 12 条（硬切/叠化/黑场/闪白 + 快速运动/静帧陷阱）；dev/test 分离。
- E09 8 条真实标签外部验证（冻结参数）：**R8 比值路线 F1 .821（±0.7s）/ .809（±0.35s）**；E09 旧基线 .682/.517；scdet .675；E04 25s 广告 .286→.909。
- 合成 test 上所有路线 ≤.68 → 未达可靠；真实标签仅 8 条且是 authoring records。
E13 没有新的 Shot 检测器；把这些作为已被验证的现行基线并保留其局限。

## 2. Scene Intelligence（新，极小规模）

`qa/E13_scene_clip_similarity.json`。方法：CLIP ViT-B/32 图像 embedding（每镜中点帧）。
- 同场景（E04 6 镜 15 对）：mean .83 / min .712 / max .976。
- 跨场景（6 镜头 × 2 外景帧 12 对）：mean .576 / min .426 / max .692。
- 序列 `[E04 6镜, E06S2, E02XHS]` 的相邻相似度在 index 6 (0.426) 与 7 (0.491) 低于 0.70 → 与**构造**场景边界一致。
- **结论：有希望，但只是 8 个 keyframe 的小样本；无人工场景标签与全场景基准。E13 不把“相邻图像相似度”当作已完成的场景切分**。`Document.structure.scenes` 仅 schema 先留着。

## 3. Motion Intelligence

E10 的连续帧运动估计已标定：static 0.05%/s；pan −6.34%/s（理论 −6.25）；zoom 方向对但幅度低估约2.4×。**本轮没有新做“主体运动 vs 摄影机运动”的独立验证**。E10 的块匹配+相似变换只能测全局运动；主体的局部运动需要目标跟踪/光流（未实现）。不得把 E10 标定等同于能区分二者。

## 4. Multimodal Timeline / Document 集成

- E10/E11 已有：镜头与 ASR 句/作者剪辑镜三个数量互不相等（E04 7/7/6；E02 XHS 14/22/8）；E11 已把 `speechSegments` 与 `shots` 分离；E11 的 `preserveFullDuration` 将 25s 文档从 19.433s 补到 25.000s。
- E13 新增 **`Document.structure`** 供视觉镜头/场景进入 Document（不改 render items；带 time/method/confidence）。**目前只是 schema 候选，没有任何分析结果写入**；`ingest` 也未调用。
- **多模态统一时间轴（视觉/语音/字幕/音乐/音效互引）仍未在 Document 内实现。**

## 5. Silent / no-speech Ingest

- 之前：`groups.length===0` 时 `ingestVideo` 抛 `NO_SPEECH`。
- E13：`MAICUT_INGEST_SILENT_FALLBACK=1` 时改走 `buildSilentVideoDocument` → 1 条 `broll` 覆盖全片、无字幕、source.type='video'。
- 仅单元测试（6s/24fps→144 帧，validateDocument 通过）；**没有做 HTTP 端到端**；**无音轨（无 audio stream）路径未处理**（代码在更早的抽 PCM 处可能失败）。无口播但有音乐/环境声的空 ASR 是这次覆盖的情况。

## 6. Editing Intelligence

E12 已完成 3 个客观缺陷修订（过暗/音频掉线/信箱黑边 3/3 标记清除，无新标记）及 E08 亮度修正。**E13 未新增编辑闭环或新视频修改**；本轮把预算放在 schema + silent fallback + scene 小实验。E12 结果仍是“注入缺陷的客观修复”，不等同专业创作。

## 7. 能力矩阵（E13 状态）

| 能力 | 状态 | 证据/边界 |
|---|---|---|
| Document.structure 可选 schema | **IMPLEMENTED_AND_VERIFIED**（单测） | 3 tests；旧文档兼容；未被 ingest 填充 |
| 静音/无口播 fallback（空 ASR，有音频） | **IMPLEMENTED_NOT_VERIFIED** | 单测通过；仅 env；未端到端；无音轨未覆盖 |
| Shot 检测 R8（继承 E10） | **IMPLEMENTED_AND_VERIFIED** | 真实标签 F1 .821/.809；合成≤.68 |
| 场景切分（CLIP embedding） | **EXPERIMENTAL** | 8 keyframe 小样本，无人工标签 |
| Frame→Shot→Scene 完整自动链 | **NOT_IMPLEMENTED** | 无 Scene 自动写入 |
| 主体运动 vs 摄影机运动 | **NOT_IMPLEMENTED** | E10 全局运动标定≠区分 |
| 多模态统一时间轴/OCR/事件 | **NOT_IMPLEMENTED** | 只有 E10/E11 分离数据 |
| 观测缺陷修复（E12） | **IMPLEMENTED_AND_VERIFIED**（继承） | 3/3 客观缺陷清除标记 |
| 人类盲评/专业审美/真实受众 | **BLOCKED_BY_HUMAN_DECISION** | 未获得 |

## 8. 最终 11 问

1. **真正理解镜头结构？** 有 R8 镜头边界（F1 .821 真实标签），但仅8条、非人工双标注；尚不完整。
2. **场景与镜头关系？** 未实现；仅极小 CLIP 相似度实验。
3. **区分主体 vs 摄影机运动？** 否。
4. **多模态时间轴可用？** 否（分离数据+设计，未整合入 Document）。
5. **静音视频正常处理？** 候选：空 ASR 时 env 开关；单测通过、无端到端；无音轨未测。
6. **视觉镜头进入 Document？** 新增 structure schema 候选，但未由 ingest 写入。
7. **自动诊断-修改-复核？** 仅 E12 客观缺陷级 3 项，非创作级。
8. **成熟工具更好？** E10 ffmpeg scdet（.675）有时更保守；R8 在真实标签更好；无一轮彻底替换。
9. **哪些路线无效/有限？** CLIP 摄影/景别 33% 淘汰；SmolVLM 单帧 0/6；Scene CLIP 只初步；仅阈值小样本。
10. **与 AI 导演差距？** 场景/运动/连续动作/叙事/审美/真实效果都缺；本轮的 schema 只是管线占位。
11. **下一步最值得？** 场景基准与 CLIP embedding/视频模型嵌入；主体跟踪/光流；silent fallback 端到端；把 structure 与 analysis 接入 document。

## 9. 文件

- `src/schema/document.ts`（Document.structure）、`src/schema/structure.test.ts`
- `src/ingest/silent-video.ts`、`src/ingest/silent-video.test.ts`、`src/ingest/video.ts`（env gate）
- `qa/E13_scene_clip_similarity.json`
- `evidence/vision_frames/`（e06s2_mid.jpg、e02xhs_mid.jpg）
- 继承：E10/E11/E12 全部证据
