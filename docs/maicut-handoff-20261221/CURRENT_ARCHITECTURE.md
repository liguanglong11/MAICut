# MAICut 当前架构地图（2026-12-21 交接快照）

**基线**：branch `experiment-14-video-intelligence-integration-20261221`，HEAD `614902d2b5e65e6cb015ec7c5df8cc59c94e22d3`。
**说明**：这是对现有代码的可核验导航，不是新的架构设计或开发授权。旧架构提案（`docs/剪辑台架构提案.md` 等，2026-12-02/03）只是历史讨论，不能当 12-21 现状。

## 1. 一张图

```text
输入 (口播视频 / 语音 / 文案 / 素材视频 / 数字人)
   ↓ src/ingest/* (+ src/asr, src/tts, src/analysis)
document JSON（唯一真值；src/schema/document.ts）
   ↓ src/plan, src/templates, src/timeline, src/chat, src/enhance
编辑 / 排镜 / 对话式编辑 / 版本
   ↓ src/server/http.ts → src/server/render.ts
单进程串行 render queue → remotion/scripts/render-*.ts（子进程、detached process group）
   ↓ temp MP4 → exclusive commit → src/server/output.ts 归档（可选）
MP4 / SRT / 剪映草稿 / FCP7 XML 等导出
```

## 2. 数据契约与核心层

- **`src/schema/document.ts`（646 行）**：document 的 Zod schema；tracks/items 双层模型；`Document.structure` 是 E13 新增的 optional 字段（shots/scenes）——旧文档无它仍应通过校验。
- **`src/ingest/video.ts`（513 行）**：视频上传/ASR/生成 talking document。E14 join：
  - `MAICUT_INGEST_SHOT_ANALYSIS=1` 时 `attachStructureShots` 用 Node 检测器写入 `Document.structure.shots`；
  - `MAICUT_INGEST_SILENT_FALLBACK=1` 时允许 `probe.hasAudio=false` 走静音 fallback（无字幕、单条 broll、无虚构语音段），绕过前置 NO_AUDIO；
  - `MAICUT_INGEST_TAIL_FIX=1` 时用 `src/ingest/timeline-preserve.ts` 保留片尾时长。
  - **三个开关不是默认产品行为**（截至 2026-12-21）。
- **`src/ingest/silent-video.ts`**：`buildSilentVideoDocument`（E13）。
- **`src/analysis/shots.ts`（62 行）**：Node R8 版 shot 检测（12fps 64x64 RGB、跨边界/段内差异比、稳健阈值、NMS、ratio≥1.5、min_gap .6）。结果 `{id,startSec,endSec,method,confidence}`；E10 真实小样本 F1 .821/.809，**不是泛化保证**。
- **`src/server/store.ts`（481 行）**：document 存储/版本/listDocs。`listDocs` 的 `shots` 优先读 `structure.shots`，`speechSegments` 排除 lead/tail；二者是**不同概念**。
- **`src/assets/store.ts`（114 行）**：内容寻址资产；`stageRenderPublicDir()` 将 `remotion/public` 复制到临时目录，`syncAssetsToPublic` 将 data/assets 同步到临时目录；原 tracked public 不被写。`src/assets/store.test.ts:44` 覆盖。
- **`src/server/http.ts`（1661 行）**：HTTP API 与前端路由。顶部注释列有 `/health`、`/api/doc/:id`、`/api/doc`、`PATCH /api/doc/:id`、`/api/render`、`/api/ingest/video`、`/api/jobs/:id`、`/api/docs` 等。路由除了最上面列出的以外还有大量编辑/模板/字幕/导出/对话接口（以该文件实际 handler 为准）。
- **`src/server/render.ts`（480 行）**：持久化 job 队列与 render pump。
  - `jobStateFile() = dataRoot()/render-jobs.json`（25-26），`jobsDir() = MAICUT_JOBS_DIR ?? build/jobs`（22-23）；state 在 dataRoot，job docs/out 在 jobsDir。
  - `parsePersistedJobs` 88–101；`ensureLoaded` 108–149（只 `ENOENT` 首次启动；其他读/验证失败 latch `stateLoadError` 并抛 `JobStateError`）；
  - `saveJobs` 151–164 原子 tmp→rename，失败 latch；
  - 新 job 状态：`recoveryNeeded` 137–146；`cancelJob` 289–312；`killRenderProcessGroup` 315–322；
  - `pump` 324–442；`commitRenderedOutput` 196–217；完成顺序 395–409：final commit → done/output 保存 → publishRender → 再保存；
  - `runChild` 444–479（detached、settle guard、30 分钟超时、组 kill）。
- **`src/server/output.ts`（52 行）**：`publishRender` 对同名文件用 `stem.mp4` / `stem-n.mp4`，COPYFILE_EXCL，不覆盖。可选归档失败不应改变已持久化 done 状态。
- **`remotion/scripts/render-document.ts` / `render-incremental.ts` / `render-segmented.ts` / `render-still.ts` / `still-server.ts`**：5 个渲染/still 入口均使用 `stageRenderPublicDir`（临时 publicDir）并 `process.once('exit', cleanup)`；原 `remotion/public` 不被写。
- **前端**：`frontend/`（历史/兼容页）与 `web/`（v49 UI、`editor-v49.html` 等）并存；实际 UI 页面以当前路由为准。

## 3. 关键数据与不变量

- `Document` JSON 是唯一业务真值；改它必须经合法 operation/version 验证。
- 渲染 job state 在 `MAICUT_DATA` 的 `render-jobs.json`；job 文件/output 在 `MAICUT_JOBS_DIR`（默认 `build/jobs`）；归档在 `MAICUT_OUTPUT_DIR`（或默认目录）。
- 渲染队列同一时刻只跑一个；不是多进程锁系统。
- 完成态必须**先** saveJobs 再归档（F-02）；如果完成态保存失败，刚 commit 的 final 会被删除，stateLoadError 保持 latched直至重启。
- 任务未完成时重启：queued/rendering → failed + `recoveryNeeded`；不会称成功。
- `stageRenderPublicDir` 是临时快照；`process.once('exit')` 清理仅能在正常退出路径触发，非正常 kill 不保证清理。无全局 shutdown handler。
- `src/analysis/shots.ts` 加入文档的 shots 是 optional（默认 env 关闭）；Scene 还没有进入产品结构。

## 4. 已验证 / 未验证 / 已知边界

**2026-12-21 重新执行**：`npm test` 535 passed / 2 skipped，`npm run typecheck` exit 0。
**E14 HTTP e2e（来自 E14 报告）**：五类 input 全 201；时长 25/6/2.5/6/6；shots 7/4/2/4/4；`/api/docs` shots/speechSegments 7/0/0/0/0。都需上述三环境开关。

**未集成/未验证**：
- Scene 自动识别与 `Document.structure.scenes`（E13 仅 8-keyframe 小实验；无标注基准）；
- 缺陷检测→修复→复核的 HTTP 闭环（E12 只有 Python 3/3 实验）；
- 长视频、更多编码/帧率、真正的批量生产吞吐；
- 静音 fallback 会丢原音轨（包括音乐）；
- Document.structure 与真实 shot ID、method/version source 尚未统一；
- Windows 无运行验证；目前只有 macOS/M1 环境的测试；
- 自动化自评不是 Human 盲评/专业评审。

## 5. 旧注释 / 文档过时点

- `src/assets/store.ts:8` 的头部注释仍说 data/assets 拷到 `remotion/public/assets`；实际写临时 publicDir（见 `stageRenderPublicDir`）。非阻断 P3。
- `remotion/scripts/render-document.ts:35` 注释仍说 `remotion/public/vo/`；实际用临时 `publicDir`。
- `docs/PROJECT.md` 最后更新 2026-12-14（“451 测试全绿”、旧 P10 下一步）未反映 535 tests 与 E1–E14；
- `docs/开发计划.md` 是 2026-12-03 记录版；
- 旧架构文档（`docs/剪辑台架构提案.md` 等，2026-12-02/03）是讨论稿，不是当前架构权威；
- `state/current.json` 的 task_status/risks/blockers 仍停在 2026-12-18 的 G1 模板（详见 `README.md` 的冲突清单）。

## 6. 证据位置

- E14：`experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md`、`qa/E14_e2e_summary.json`、`evidence/e2e/`
- E13/E10：`experiments/EXPERIMENT-13/...`、`experiments/EXPERIMENT-10/...`
- 浏览器/HTTP：`src/server/http.ts`、`src/server/store.ts`
- 渲染：`src/server/render.ts`、`remotion/scripts/*.ts`、`src/server/output.ts`
- 资产：`src/assets/store.ts`
- 历史 Video DNA：`audits/20261221_video_dna_archaeology/`
