# EXPERIMENT-14 · Video Intelligence Integration & Validation

**2026-12-21 · 分支 `experiment-14-video-intelligence-integration-20261221`**  
**状态：SELF_REVIEW_PASS（Harness 内部）**；HARNESS_REPORTED 待本轮 Workbench 发布。未改 main、未覆盖旧 DNA、未付费。

## 0. 一句话

本轮把 E10–E13 分散的能力接入了**真实 HTTP Ingest 链路**：5 类视频（口播 / 音乐无口播 / 环境音无口播 / 无音轨 / 静音音轨）全部 201 成功；Document 保存读回后 `structure.shots` 有真实镜头（7/4/2/4/4 个）、时长 25/6/2.5/6/6 全部等于源时长、`listDocs` 的 `shots` 与 `speechSegments` 也已分离。**Scene 未集成（证据不足），缺陷修复闭环尚未接入产品 HTTP（只有 E12 Python 实验）**。

## 1. 本轮实际改动

- `src/analysis/shots.ts`：Node 版 R8（12fps 64×64 RGB → 跨边界/段内差异比 → 稳健阈值 → NMS → ratio≥1.5 → min_gap0.6 合并）。`detectShotBoundaries` 返回 `{id,startSec,endSec,method,confidence}`。E10 的参考：真实 8 标签 F1 .821/.809。
- `src/ingest/video.ts`：
  - `MAICUT_INGEST_SHOT_ANALYSIS=1` 时 `attachStructureShots` 将 shots 写入 `Document.structure.shots`（失败只加 warning，不伪造）。
  - `probe.hasAudio=false` 时跳过 ASR（发 `NO_AUDIO_STREAM` 警告），不再提前 NO_AUDIO 抛 422（仅当 `MAICUT_INGEST_SILENT_FALLBACK=1`）。
  - ASR 空 → 已有 E13 `buildSilentVideoDocument`（`MAICUT_INGEST_SILENT_FALLBACK=1`）：整片一条 `broll`、无字幕、无虚构 SpeechSegment。
  - 修复了 E11 tail fix 的 `const doc` 赋值 bug（改为 `let doc`）。
- `src/server/store.ts`：`listDocs` 的 `shots` 优先读 `structure.shots`（否则旧的非 talking composite），`speechSegments` 排除 lead/tail 伪 talking；修复 `shots` 是 number 时误写 `shots.length` 的 bug。
- 测试：新增 `src/analysis/shots.test.ts`（2 条）；全量 `npx vitest run` **535 passed / 2 skipped**；`tsc --noEmit` 无错。

## 2. HTTP 端到端矩阵（真实请求 `/api/ingest/video` → doc → `/api/doc/:id` → `/api/docs`）

服务：隔离 `MAICUT_DATA=/tmp/e14_maicut_data2`、`MAICUT_INGEST_SILENT_FALLBACK=1`、`MAICUT_INGEST_TAIL_FIX=1`、`MAICUT_INGEST_SHOT_ANALYSIS=1`；port 8942/8944。

| 类型 | HTTP | 时长源 / 时间线 | shots | captions | 警告 |
|---|---:|---|---:|---:|---|
| 口播 E04 25s（30fps） |201|25 / 25.0|7|7|—|
| 音乐无口播 E06 S1 6s（24fps） |201|6 / 6.0|4|0|NO_SPEECH_SILENT_FALLBACK|
| 环境音无口播 E05 S2 2.5s |201|2.5 / 2.5|2|0|NO_AUDIO_STREAM, NO_SPEECH_SILENT_FALLBACK|
| 无音轨 6s |201|6 / 6.0|4|0|NO_AUDIO_STREAM, NO_SPEECH_SILENT_FALLBACK|
| 静音音轨 6s |201|6 / 6.0|4|0|NO_SPEECH_SILENT_FALLBACK|

- 口播 doc: 7 镜边界 [0,.333,3.833,7.917,12.833,18,20.667,25]（R8 Node）；`/api/docs` 显示 shots 7、speechSegments 7（lead/tail 不计）；timeline end=25（tail fix 生效；旧文档 19.433）。
- 读回 `/api/doc/doc_1`：结构 shots 7、items 25（含 lead/tail 原片 + 7 caption）；旧结构无 structure 的文档依然通过 `validateDocument` 的旧测试。
- `listDocs` 最终（`docs_list_final.json`）：shots 7/4/2/4/4，speechSegments 7/0/0/0/0，duration 25/6/2.5/6/6。
- **失败证据保留**：第一轮 e2e 得 500 “Assignment to constant variable.”（E11 tail-fix 对 const doc 赋值）与 422 NO_AUDIO（无音轨前置闸），修复后重跑 5/5 201；旧响应保存为 `*.fail1.json`。

## 3. 未完成/未接入

- **Scene Intelligence：未集成**。E13 的 CLIP embedding 相似度小实验（8 keyframe）仍只是 EXPERIMENTAL；没有标注场景基准，未自动写入 `Document.structure.scenes`。
- **缺陷检测/修复闭环：尚无产品 HTTP 入口**。E12 已有 3 个客观缺陷修订（过暗/音频掉线/信箱黑边，3/3 标记清除）但仍是 Python 实验；本轮未将其接入 HTTP/API 或自动回滚层。
- `MAICUT_INGEST_SILENT_FALLBACK / TAIL_FIX / SHOT_ANALYSIS` 仍是**环境变量开关**，未成为默认产品行为；`structure` 仅 shots 字段被填，无 scenes。
- 场景/动作/运镜/审美/叙事等能力未在本轮推进；E12 CLIP 摄影标签 33% 的负结果保留。
- 长视频、不同编码/长视频稳定性等 e2e 未测；仅 4 类 + 3 长度/帧率。

## 4. 能力矩阵（E14）

| 能力 | 状态 | 证据/边界 |
|---|---|---|
| HTTP Ingest 接受口播/无口播/静音/无音轨 | **IMPLEMENTED_AND_VERIFIED** | 5/5 201 via HTTP；env 开关 |
| 时长时间线完整保留 | **IMPLEMENTED_AND_VERIFIED** | 25/6/2.5/6/6 与源相等；E11 tail fix（在 env 下） |
| Shot 检测器接入 Node → Document.structure.shots | **IMPLEMENTED_AND_VERIFIED** | 5 文档读回有 shots；E10 真实 F1 .821/.809（同参数）；Node 纯函数单测 |
| listDocs shots/speechSegments 分离 | **IMPLEMENTED_AND_VERIFIED** | /api/docs 7/0/0/0/0 与 7 镜 |
| Scene 自动识别/关联 | **NOT_IMPLEMENTED（EXPERIMENTAL）** | E13 小样本，不写 scenes |
| 缺陷检测-修改-复核产品 HTTP | **NOT_IMPLEMENTED** | E12 Python 3/3 证据；无 API |
| 背景音无口播 fallback / 无音轨路径 | **IMPLEMENTED_NOT_VERIFIED**（结构上已验证 HTTP 201） | 单测+HTTP 201；但 music 音的 audio 被静默 fallback丢弃（source hasAudio false等）—需审 |
| 旧文档兼容 | **IMPLEMENTED_AND_VERIFIED** | 全量 535 passed |

## 5. 最终 12 问

1. **无口播/静音/无音轨能通过 HTTP 吗？** 是，5/5 201（需环境开关）；音乐/环境音/静音均落到单条 broll fallback。局限：静音 fallback 不带音轨（即便原片有音乐），未保留原音频。
2. **时长完整吗？** 是：25/6/2.5/6/6 等于源；修复了 E11 tail 的 const bug。
3. **Shot 真正来自分析器并写入？** 是：Node R8 → `structure.shots`；7/4/2/4/4。
4. **保存读回仍然正确？** 是：`/api/doc` 与 `/api/docs` 读回正确；旧文档兼容测试通过。
5. **Scene 有独立验证吗？** 没有；未集成。
6. **Scene 关联 Shot？** 没有（structure.scenes 空）。
7. **客观缺陷产品链路？** 未接 HTTP；E12 Python 实验有 3/3 但不是在产品链路内。
8. **副作用？** 未做 HTTP 级修复副作用；E12 在注入缺陷上无新标记（旧证据）。
9. **旧 Document 兼容？** 测试通过（无 structure 文档仍校验）。
10. **E10/11/12 回归？** 全量 535 tests + 原 R8/先验证据保留。
11. **哪些 IMPLEMENTED_AND_VERIFIED？** Ingest 5 类、时长时间线、Node R8 shot、structure.shots 保存读回、listDocs 分离、旧文档兼容。
12. **哪些 EXPERIMENTAL/NOT_IMPLEMENTED？** Scene、缺陷 HTTP 修复闭环、主体运动/语义等仍缺；env 开关未默认。

## 6. 文件

- `qa/E14_e2e_summary.json`（5 类结果）
- `evidence/e2e/`（cases.json、ingest_*.json、doc_*.json、docs_list_final.json、*.fail1.json）
- `src/analysis/shots.ts`、`src/analysis/shots.test.ts`
- `src/ingest/video.ts`、`src/server/store.ts`、`src/schema/document.ts`（E13 structure）、`src/ingest/silent-video.ts`
- 回归：`npx vitest run` 535 passed
