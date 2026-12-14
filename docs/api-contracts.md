# 接口契约（P0-4）

> 原则：**前端只有一个写入口、一个读入口、一个出片口。**
> 代码：`src/ops/apply.ts`（ops 应用 + 指纹），7 条测试。

## 一、通用约定

| 项 | 约定 |
|---|---|
| 格式 | JSON，UTF-8 |
| 版本 | 每次写入产生新 `version`（整数，单调递增） |
| 并发 | 乐观锁：`PATCH` 必须带 `baseVersion`，不匹配返回 409 |
| 鉴权 | 自用工具，内网免鉴权；对外暴露时再加 token |
| 幂等 | `POST /api/render` 以 `(docVersion, aspect)` 为幂等键 |

## 二、读：`GET /api/doc/:id`

```jsonc
// 200
{
  "id": "proj_1",
  "version": 7,
  "doc": { /* document v1 */ },
  "fingerprints": { "i1": "ab12…", "i2": "cd34…" },
  "durationFrames": 360
}
```

错误：`404 DOC_NOT_FOUND`

## 三、写：`PATCH /api/doc/:id`

```jsonc
// 请求
{
  "baseVersion": 7,
  "ops": [
    { "op": "set",     "path": "/items/1/params/lines/0/text", "value": "改过的文案" },
    { "op": "append",  "path": "/items", "value": { /* 新 item */ } },
    { "op": "remove",  "path": "/items/2" }
  ]
}
```

```jsonc
// 200
{
  "version": 8,
  "changedItems": ["i2", "i3"],
  "affectedRanges": [{ "from": 90, "to": 269 }],   // 帧，已合并重叠
  "estimatedMs": 7300,                             // 粗估（按 0.12s/帧 + 固定开销）
  "warnings": []
}
```

规则：

1. 应用后**必须**通过 `validateDocument`；不通过返回 `422 INVALID_DOC`，**不落盘**。
2. `changedItems` 由**指纹差**得出（`reason` 不参与指纹，改理由不触发重渲）。
3. `affectedRanges` = 所有变更 item 的 `[from, from+durationInFrames)`，相邻/重叠合并；有转场的边界把前后各扩一镜。
4. 版本号冲突 `409 VERSION_CONFLICT`，客户端需重新 GET 再提交。
5. 未知 op / 非法路径 `400 BAD_OP`。

## 四、出片：`POST /api/render`

```jsonc
// 请求
{
  "docId": "proj_1",
  "version": 8,          // 可选：不传则用最新
  "aspect": "9:16",      // 项目预设，必须与 doc.project.aspect 一致
  "quality": "final"     // final | preview(0.5x)
}
```

```jsonc
// 202
{ "jobId": "job_9f3a", "status": "queued" }
```

## 五、进度：`GET /api/jobs/:id`

```jsonc
{
  "id": "job_9f3a",
  "status": "rendering",           // queued|rendering|assembling|qc|done|failed
  "progress": 0.62,
  "stages": [
    { "key": "clips",  "state": "done",    "detail": "渲 3 段（缓存命中 9 段）" },
    { "key": "assemble","state": "running", "detail": "拼装中" },
    { "key": "qc",     "state": "pending" }
  ],
  "output": null
}
```

完成后 `output = { url, durationSec, sizeMB, qc: { total, items[] } }`。

## 六、错误码

| code | HTTP | 含义 | 客户端动作 |
|---|---|---|---|
| `DOC_NOT_FOUND` | 404 | 文档不存在 | 回列表 |
| `VERSION_CONFLICT` | 409 | baseVersion 过期 | 重新 GET |
| `INVALID_DOC` | 422 | 应用 ops 后校验失败 | 展示 `issues` |
| `BAD_OP` | 400 | 未知 op / 非法路径 | 修正 ops |
| `ASPECT_MISMATCH` | 400 | render 的 aspect 与文档不一致 | 用文档的 aspect |
| `RENDER_BUSY` | 429 | 队列满 | 退避重试 |
| `QC_FAILED` | 422 | 质检不过且已回退整片重渲仍失败 | 人工介入 |

## 七、ops 语法

| op | 语义 | 目标 |
|---|---|---|
| `set` | 有则覆盖，无则创建 | 任意路径 |
| `replace` | 必须存在，否则报错 | 任意路径 |
| `remove` | 删除字段或数组元素（数组会前移） | 任意路径 |
| `append` | 向数组末尾追加 | 路径必须指向数组 |

路径用 JSON Pointer：`/items/2/params/title`。

## 八、契约测试（已实现部分）

- ops：set / replace / remove / append / 非法路径 / 指纹稳定性（7 条）
- document 校验：引用完整性 / 重叠 / 转场夹取 / kind params（11 条）

HTTP 层尚未实现；建议 P1 用 `node:http` 起一个内存版，先跑通「GET → PATCH → 校验」闭环。

## 九、未定

| 项 | 说明 |
|---|---|
| 文档存储 | 内存 / JSON 文件 / SQLite，P1 定 |
| 多人协作 | 暂不做；乐观锁已能防覆盖 |
| 资产上传 | 复用旧后端 `/api/media/*` 还是重写，P1 定 |
| 鉴权 | 内网先免 |

---

## 变更（2026-12-03）：P2 增量渲染接口

### `POST /api/render`
请求体新增 `voDir`（可选，配音 wav 目录；默认不传则仅渲画面）。

真正开始渲染：任务入队（串行），立即返回 `202`。

### `GET /api/jobs/:id`
```json
{
  "id": "job_1",
  "status": "queued|rendering|done|failed",
  "progress": 0.6,
  "stages": [{ "key": "clips", "state": "running", "detail": "渲染 s3" }],
  "output": { "file": "/abs/path/job_1.mp4" }
}
```

### `GET /api/jobs`（新增）
返回全部任务列表。

### `GET /api/jobs/:id/file`（新增）
返回成片 `video/mp4`（流式），未完成时 `404 OUTPUT_NOT_READY`。

### 实测
| 场景 | 耗时 |
|---|---|
| 冷启动（4 镜全渲） | 81s |
| 无改动（4 镜全命中） | 5s |
| 改 1 镜 | 22s |

### 注意
- `PATCH /api/doc/:id` 的版本字段是 `baseVersion`（不是 `version`）。
- 渲染在子进程里跑（`remotion/scripts/render-incremental.ts`），崩溃不影响 API。

### 质检阶段（qc）
`stages` 现在包含 `clips / assemble / qc / done`。

- 每镜抽一帧与缓存片段比对，SSIM < 0.999 → 自动**退回全片渲染**
- 校验项：帧数、时长、音轨存在与时长、抽帧 SSIM
- 日志关键字：`QC pass ...` / `QC FAIL ...` / `QC fallback -> full render`

### `GET /api/doc/:id/versions`（新增）
返回该文档的历史版本号：`{ id, versions: [1,2,3] }`。

### 持久化（2026-12-03）
- 目录：`$MAICUT_DATA`（默认项目根 `data/`）
- `data/docs/<id>.json` 当前版本；`data/history/<id>/v<n>.json` 版本快照（保留最近 20 个）
- 写入用临时文件 + rename，原子替换；启动时懒加载，坏文件跳过

### 合规闸门（2026-12-03）
- `POST /api/doc` / `PATCH /api/doc/:id` 响应带 `compliance: { blocked, blockCount, warnCount, hits? }`
- `POST /api/render`：有 block 级违规时返回 `422 COMPLIANCE_BLOCK`（含 `hits`）；显式 `force: true` 可越过
- 扫描范围：字幕 cue 文本 + 卡片 title/lines/sub（不扫音频、素材）

## 时间轴命令（2026-12-03）

四个命令都要求 `baseVersion`（乐观锁），成功后版本 +1，返回 `compliance`。

```http
POST /api/doc/:id/split          { baseVersion, itemId, localFrame }
POST /api/doc/:id/ripple-delete  { baseVersion, from, to }
POST /api/doc/:id/insert         { baseVersion, atFrame, item }
POST /api/doc/:id/undo           { baseVersion }
```

- `split`：切开镜头、字幕（按时间切 cue）、背景；**音频不支持切开**（会破坏音画同步）
- `ripple-delete`：删除 [from,to) 帧，后面的整体左移；跨镜时两侧截短/前移
- `insert`：插入一段，后面的整体右移
- `undo`：按 `history/<id>/stack.json` 游标回退，不写入新 history

## 辅助页接口（2026-12-03）
- `GET /api/docs` 每项新增 `aspect` / `shots` / `durationSec`
- `GET /api/broll`：读 `build/catalog.json`，返回 `{ total, items }`；没有目录时 `404 NO_CATALOG`
- 页面：`/works.html`（作品）、`/jobs.html`（任务，4s 轮询）、`/materials.html`（素材台账）

### `POST /api/doc/:id/add-template`（2026-12-03）
`{ baseVersion, position: 'head'|'tail', title?, kicker?, durationSec? }`
插入 title 镜型：head 插到 0（整体右移），tail 追加到总时长之后。

### `POST /api/doc/:id/set-kind`（2026-12-03）
`{ baseVersion, itemId, kind, params? }`
切换 composite 镜头的 kind；不传 params 时按当前卡文推导合法默认参数（chart/slide/timeline 等）。`still_kenburns` 需要该镜有背景图。

### `POST /api/doc/:id/still`（2026-12-03）
`{ frame, scale? }` → 返回 `image/png`。
按「文档版本 + 帧号」缓存（改文档即失效）；串行渲染，避免抢浏览器。首帧约 40s，命中后 0.1s。

### 模板库（2026-12-03）
- `GET /api/templates`：返回 3 个片头 + 3 个片尾模板（id/position/label/variant/kicker/title/durationSec）
- `POST /api/doc/:id/apply-template` `{ baseVersion, templateId, title? }`：插入 title 镜型；head 插到 0，tail 追加
- title 镜型新增 `variant: 'bar' | 'center' | 'minimal'`

### 模板扩展（2026-12-03）
- `title` params 新增 `bg`（内容寻址静帧）与 `overlay`（0–0.9 压暗）
- 模板 8 个：片头 bar/center/minimal/**cover**，片尾 thanks/center/minimal/**cover**
- cover 模板应用时自动取素材库第一张静帧；没有则降级为纯文字

### 模板音效（2026-12-03）
- 片头模板附 `chime`，片尾附 `whoosh`（ffmpeg lavfi 合成，内容寻址 `assets/sfx/<hash>.wav`）
- 应用模板时自动添加 `t_sfx` 音轨 item（volume 0.9），随模板头/尾对齐

### `POST /api/doc/:id/add-transition-sfx`（2026-12-03）
`{ baseVersion, volume? }`：在除第一镜外的每个切点插入 whoosh（提前 0.15s，±0.5s 内已有音效则跳过）。

### 配乐（2026-12-03）
- `GET /api/music`：返回素材库音乐（前 60 首：id/title/mood/genre/durationSec/url）
- `POST /api/doc/:id/add-bgm` `{ baseVersion, trackId?, volume? }`：下载到内容寻址库并按总时长循环铺满 `t_music`；重复应用会替换旧 BGM

### 入场转场（2026-12-03）
- `GET /api/transitions`：25 种类型（P4 补 pinwheel/burn/ripple/bookFlip/crossWarp/swap）
- `POST /api/doc/:id/set-transition` `{ baseVersion, itemId, type, dur? }`：设置 `transitionIn`；超过「较短相邻镜 50%」自动夹取
- 渲染为**入场效果**（不重叠），音画同步不受影响

### 版本（2026-12-03）
- `GET /api/doc/:id/version/:v`：读取历史版本文档
- `POST /api/doc/:id/restore` `{ baseVersion, version }`：恢复到指定版本（写入新版本，保留历史，可再撤销）

### J-cut（2026-12-03）
- `POST /api/doc/:id/apply-jcut` `{ baseVersion, jcut? }`：把每句旁白起点提前 `jcut` 秒（默认 0.3），画面/字幕不动
- `POST /api/new-project` 支持 `jcutSec`（默认 0）

### 字幕/无字版（2026-12-03）
- `GET /api/doc/:id/subtitles.srt`：按 caption cues 导出 SRT（绝对时间）
- `POST /api/render` 支持 `withoutCaptions: true`（渲染跳过 caption 层）

### 双语字幕（2026-12-03）
- `POST /api/doc/:id/translate-captions` `{ baseVersion, model? }`：批量翻译字幕 → 写入 `cue.textEn`
- `GET /api/doc/:id/subtitles.srt?lang=zh|en|both`：中文 / 英文 / 双语 SRT

### 按句双语（2026-12-03）
- `POST /api/doc/:id/toggle-bilingual` `{ baseVersion, shotId }`：切换该镜头第一句字幕的英文显示（`cue.bilingual`）
- 渲染时 `cue.bilingual === false` 则只显示中文

### 批量双语（2026-12-03）
- `POST /api/doc/:id/set-bilingual-batch` `{ baseVersion, mode: all|none|titles|first }`
  - `titles`：只保留 title / bignews 镜头句子的英文

### 按句样式（2026-12-03）
- `cue.style` 可覆盖字号/颜色/描边/背景（部分字段）
- `POST /api/doc/:id/apply-sentence-styles` `{ baseVersion, preset: title-accent|reset }`

### 关键词高亮（2026-12-03）
- `cue.highlights: string[]`（≤10）：整句里这些词用品牌色加粗
- `POST /api/doc/:id/apply-highlights` `{ baseVersion, mode: numbers|reset }`：自动提取数字

### 卡拉 OK（2026-12-03）
- `caption.karaoke: boolean`；渲染按句时长/字数均分逐字着色
- `POST /api/doc/:id/toggle-karaoke` `{ baseVersion, on }`

### 逐词时间（2026-12-03）
- 新建项目默认对每句 TTS 音频做实时 ASR（paraformer-realtime-v2），写入 `cue.words` 字词级时间
- `alignWords: false` 可关闭（更快）；失败自动回退整句均分

### 字幕动画（2026-12-03）
- `caption.inAnim: none|fade|slideUp|slideDown|pop`、`caption.outAnim: none|fade`
- `POST /api/doc/:id/apply-caption-animation` `{ baseVersion, inAnim, outAnim }`
- 剪映导出：入场用 TEXT_INTRO；`outAnim=fade` 导出为文本透明度关键帧（`KFTypeAlpha`，最后约 0.35s 淡出）

### 移动 item（2026-12-03）
- `POST /api/doc/:id/move-item` `{ baseVersion, itemId, from }`：移动音频/字幕起点；composite 拒绝

### 工程管理（2026-12-03）
- `PATCH /api/doc/:id/meta` `{ name }`：重命名（≤40 字）
- `DELETE /api/doc/:id`：删除文档及版本历史

### 任务取消（2026-12-03）
- `DELETE /api/jobs/:id`：取消排队或渲染中的任务（渲染中会 kill 子进程）

### 口播视频导入（2026-12-04）

```http
POST /api/ingest/video?filename=talk.mp4&title=我的口播&aspect=9:16
Content-Type: video/*
Body: 原片二进制（流式落盘）
```

- 参数走 query（body 就是文件）：`filename` 决定扩展名、`title` 写 JSON `meta.title` + 工程名、`aspect` 可强制 `9:16|16:9`（缺省按画面方向）。
- 上限 `MAICUT_MAX_UPLOAD_MB`（默认 512MB），超限 `413 PAYLOAD_TOO_LARGE`。
- 流程：原片内容寻址入 `data/assets/upload/` → 非 H.264/非 MP4 先转 H.264 代理（手机 `.mov`/HEVC）→ 抽 16k PCM 整段 ASR（>60s 分段 + 0.5s 重叠）→ 按 ASR 句界断句 → talking 镜头 + 原声 wav（`assets/vo/`）+ caption。
- 成功 `201`：

```json
{ "id":"doc_3", "version":1, "name":"我的口播", "sentences":7, "durationSec":13.61,
  "width":1080, "height":1920, "fps":30, "aspect":"9:16", "asrMs":2897, "totalMs":3892, "chars":47 }
```

- 错误：`400 EMPTY_UPLOAD`、`413 PAYLOAD_TOO_LARGE`、`415 UNSUPPORTED_TYPE`、`422 NO_AUDIO / ASR_FAILED / NO_SPEECH`。
- `ASR_FAILED` / `NO_SPEECH` 返回 `original: { assetId, src }`：原片已入库，用同一文件重试会命中内容寻址，不产生半成品文档。
- 文档结构：每句一个 `composite(talking)`（`params.startFromSec` = 句首）+ 一个 `audio` item（同一 wav，`trimIn` = 句首）+ 一个 `caption`（`cue.words` 字级时间）；`source.assetId/durationSec/language/asrModel` 记录原片与模型。
- 说明：实时 ASR 的 `words[].begin_time` 会压缩停顿（实测 0.7s → 0.24s），断句/入点用 `sentence.begin_time/end_time`；标点在 `sentence.text`，已回填到词尾。

### 转写编辑（2026-12-04）

```http
POST /api/doc/:id/delete-sentence        { baseVersion, shotId }
POST /api/doc/:id/delete-word            { baseVersion, shotId, wordIndex }
POST /api/doc/:id/update-transcript-text { baseVersion, shotId, text }
```

- `delete-sentence`：把该句的镜头、`t_voice` 原声、字幕作为一束波纹删除，后面内容左移。
- `delete-word`：在词的起止边界把 `talking/pip` 镜头 + 原声 + 字幕切成左/中/右，再波纹删除中段——画面和声音都跳过该词（跳剪），不是只改字幕。`wordIndex` 是该字幕所有 cue 展平后的词序号（0 基）；仅支持带原声的口播镜头。
- `update-transcript-text`：只改字幕文本，不动原声；新文本与逐词时间不一致时清掉 `cue.words`，避免卡拉 OK 显示旧词。
- 三个命令都要求 `baseVersion`，走版本历史，可用 `POST /api/doc/:id/undo` 撤销；成功返回 `{ version, changed, compliance }`。
- 附带修复：`split`/转写切分后，左右字幕的 `text` 按保留的词重算（原先两段都显示整句）。

### 剪映草稿导出（2026-12-04）

```http
POST /api/doc/:id/export/jianying
Content-Type: application/zip
```

- 响应头：`X-Draft-Stats`（JSON：tracks/segments/materialShots/fallbackShots 等）、`X-Draft-Warnings`（URI 编码的字符串数组，前端已提示）。
- `talking / pip / broll`：导出**原始素材段**（不烧字），入点取 `params.sourceInSec`（回退 `startFromSec`），并优先用 `params.sourceAssetId → assets[id].url` 解析文件；有 `t_voice` 配音覆盖该镜时画面声静音，避免与配音双声。字幕继续走文本层（narration/高亮/卡拉OK）。
- 卡片类镜型（bigword/chart/title 等）仍用烧字缓存片段；这是架构限制（剪映无法重建程序化版式）。
- 回退规则：原始文件不存在、读不到时长、入点+片段超过素材时长、画幅比例不一致、`loop`/`speed≠1` → 回退缓存片段（可能烧字）并写入 warnings；无缓存则黑底占位。
- 音频：`t_voice` 的 `trimIn` 写入剪映 `source_timerange.start`，整段 wav 不再每句从 0 播；同一 wav 被多句引用时只入包一次。
- 体积：原始素材按整段入包，zip 体积≈原片大小（大文件导出会慢）；这是保留“可替换原素材”的代价。

### FCP7 XML 导出（2026-12-04，P2 可选）

```http
POST /api/doc/:id/export/fcp7
Content-Type: application/xml; charset=utf-8
```

- 输出 xmeml v5，Premiere Pro / DaVinci Resolve 可导入。
- 视频：`talking/pip/broll` 用原始素材段（`sourceInSec/startFromSec` 入点），卡片类用烧字缓存片段；源帧率与项目帧率不同时按源帧率换算 in/out。
- 音频：按 `t_voice / t_music / t_sfx` 分轨；`trimIn` 写入 `in` 点。
- **不带字幕、转场、特效**（计划内边界）；字幕请用 SRT/剪映文本层。
- 缺素材且无缓存的镜头跳过并在 XML 中留空；响应头 `X-Export-Warnings` 返回提示（URI 编码数组），`X-Export-Stats` 返回 `{shots,videoClips,audioClips,materialShots,fallbackShots,cardClips,skippedShots}`。

### 对话式编辑（2026-12-04，P6）

```http
POST /api/doc/:id/chat
{ "message": "删除第2镜", "baseVersion": 3, "currentShotId": "s2", "llm": true }
```

- 自然语言 → 24 条受控意图之一（规则优先，未命中走 qwen JSON；`llm:false` 可只用规则）。
- 返回 `{ reply, intent, confidence, source: rule|llm, needsConfirm, baseVersion, preview:{summary,changed,ranges,sideEffect?} }`。
- **不落盘**；低置信度/缺参数/听不懂返回 `{ clarify:true, reply }`。
- `baseVersion` 与当前不一致返回 409。

```http
POST /api/doc/:id/chat/apply
{ "baseVersion": 3, "intent": { "action": "delete_shot", "shot": 2 } }
```

- 只接受 `Intent` 白名单（Zod）；任意 ops/脚本 → 400 `BAD_INTENT`。
- 成功返回 `{ version, changed, affected, reply, compliance }`；每次 apply 生成一个新版本，可 `POST /api/doc/:id/undo` 撤销。
- `render` 意图：先过合规闸门，blocked 返回 `422 COMPLIANCE_BLOCK`，否则 `202 {jobId}`。
- 落盘文档写 `meta.lastEditSource='chat'`。
- 完整指令表见 [chat-commands.md](chat-commands.md)。


### P4 音频轨编辑 / L-cut（2026-12-04）

```http
POST /api/doc/:id/split-audio       { baseVersion, itemId, localFrame }
POST /api/doc/:id/delete-audio      { baseVersion, itemId }
POST /api/doc/:id/duplicate-audio   { baseVersion, itemId }
POST /api/doc/:id/apply-lcut        { baseVersion, lcut? }
```

- `split-audio`：切开 audio item，右段 `trimIn += 切点秒数`，音频内容接续；`split` 命令也会自动识别 audio。
- `delete-audio` / `duplicate-audio`：只在本轨波纹移动，不动画面/字幕；可撤销。
- `apply-lcut`：与 J-cut 对称；前句音频延长 d、非末句后移 d（连续原声时形成跨切点）；画面/字幕/时间轴长度不变。

### P7 Look / 蒙版（2026-12-04，字段级，无新接口）

```jsonc
"project": { "look": { "lut": "assets/lut/x.cube", "exposure": 0.3, "contrast": 1.1, "saturation": 1.05 } },
"items": [{ "filter": { "exposure": -0.2 }, "mask": { "shape": "ellipse", "x": .2, "y": .2, "w": .6, "h": .6, "featherPct": .1, "invert": false } }]
```

- 生效范围：`project.look` 只作用于素材类镜型（talking/pip/broll/still_kenburns）与 video/image；卡片类保持品牌色。`item.filter` 优先。
- 预览/渲染：CSS `brightness(2^EV) contrast() saturate()`；蒙版硬边 `clip-path`、羽化/反转 `mask-image`；字幕不调色。
- 导出：剪映/FCP7 的素材段用 ffmpeg 烘焙 Look（`lut3d` + 乘法曝光 + eq），缓存键含源文件/Look/入点/时长；蒙版仅警告不还原。
- QC：`colorMode=true` 时 SSIM 阈值 0.99（普通 0.995），日志标注「调色模式」。
- 边界：LUT 预览无 CSS 等价物；CSS 与 ffmpeg 色彩允许轻微差异（已记录风险）。

### P10 数字人 / 口型同步（2026-12-04）

```http
GET  /api/lipsync/providers
POST /api/lipsync/jobs
GET  /api/lipsync/jobs/:id
DELETE /api/lipsync/jobs/:id
```

创建任务：
```json
{
  "image": "assets/still/person.jpg",
  "audio": "assets/vo/voice.wav",
  "consentId": "consent_demo_1",
  "avatarId": "avatar_demo",
  "voiceId": "voice_demo",
  "title": "数字人口播",
  "provider": "fallback",
  "maxCostUsd": 5,
  "ingest": true
}
```

- `consentId` 必填；无授权直接 422 `CONSENT_REQUIRED`，只支持本人/已授权形象。
- `image`/`audio` 可用本地 `assets/` 相对路径或 `imageAssetId`/`audioAssetId`。
- 成本：`provider` 单价 × 音频分钟；超过 `maxCostUsd`（缺省 `LIPSYNC_MAX_COST_USD=5`）返回 422 `COST_LIMIT`。
- 异步：202 返回 `job{id,status,...}`；轮询 `GET /api/lipsync/jobs/:id`；10 分钟超时；`DELETE` 取消。
- 供应商：`videoretalk`（阿里云百炼，已接真实；配置了 `DASHSCOPE_API_KEY` 时**默认**使用：临时 OSS 上传 → 异步任务 → 轮询下载）、`fallback`（无 key 或显式指定时用，ffmpeg 静态人像+音频，无口型同步）、`heygen/did/sync/volcengine/tencent`（适配位，未配置时自动回退）。
- VideoRetalk 限制：2s<视频/音频<120s、视频≤300MB/音频≤30MB、视频 640–2048 边长/15–60fps；本地文件自动传百炼临时存储（`oss://`，48h）。
- 长音频：>100s 自动按 100s 切段（末段 <2s 并入前段），每段提交，全部完成后 ffmpeg concat；单段仍受 120s 限制。
- 实测短任务：5.63s 输出约 75–105s、$0.0563、回流 ASR 3 句/3 镜。
- 吞吐定标（720p，串行队列）：30s 单段 323s/$0.2997；2×30s 619s/$0.5994（首段 322s，第二段等首段完成）。约 **10.5×实时** → 3min≈31min，**≤10min 不通过**；缩小分段（`LIPSYNC_VR_CHUNK_SEC`）不改善。
- 长任务按预估自动放宽 `timeoutMs`（也可传 `timeoutMs` / `LIPSYNC_TIMEOUT_MS`），并在 job.warnings 提示超验收。
- 生成产物入 `assets/avatar/`，然后 `ingestVideo(preUploaded)` 回流 P1（ASR/断句/talking/字幕）；返回 `{assetId,assetSrc,docId,fallback,warnings,costUsd}`。
- 元数据：`source.type='avatar'`，`source.avatarId/voiceId/consentId`；asset `provenance.enhancedBy/consentId/avatarId`。
- 任务状态为内存态（重启后丢失），但产物 `assets/avatar/` 与回流文档已落盘。
- VideoRetalk 短任务已真实跑通；3 分钟分段代码已实现但实测超 10min，口型 <80ms 未量化。


### P10 数字人口播模板（新建项目）

`POST /api/new-project` 支持：
```json
{
  "aspect": "9:16",
  "style": "avatar",
  "voice": "Cherry",
  "script": "大家好。最后记得关注。",
  "avatarSrc": "assets/video/person.mp4",
  "avatarConsentId": "consent_1",
  "avatarMaxSec": 20
}
```
- 文案 → 逐句 TTS → 全屏 talking 镜 → 自动片头/片尾 `lipSync=true`（<2s 跳过）。
- `avatarSrc` 支持本地图片或视频（`assets/` 或绝对路径）。图片会先走万相 `wan2.6-i2v-flash` 生成 5s 无声动态底片（720P，$0.18，可配 `WAN_I2V_MODEL/WAN_I2V_RESOLUTION`）；额度/接口失败时回退项目画幅的静态底片，仍可继续 VideoRetalk。响应 `warnings` 会说明。
- 之后在编辑器「数字人」面板点“生成口型”。

### P10 选择性口型模板（2026-12-04）

```http
POST   /api/doc/:id/avatar/plan
POST   /api/doc/:id/avatar/generate
GET    /api/avatar/jobs/:id
DELETE /api/avatar/jobs/:id
GET    /api/avatar/jobs
```

规划（持久化到新版本，返回预估）：
```json
{
  "baseVersion": 1,
  "assetId": "av_xxx",
  "consentId": "consent_1",
  "mode": "head-tail",
  "headCount": 1,
  "tailCount": 1,
  "maxLipSyncSec": 45,
  "provider": "videoretalk"
}
```

- `mode`: `head-tail` 片头/片尾、`shots` 指定镜、`all` 全部 talking/pip。
- 只标记 `talking/pip`；无 TTS 音频、<2s、或加入后超过 `maxLipSyncSec` 的镜头跳过并 warning。
- 返回 `{version,changed,plan,totalSec,estimateCostUsd,estimateSec,warnings}`。
- `POST /avatar/generate`：202 返回 `{job}`；任务逐镜调用 provider，按「人像+该句音频+时长+provider」缓存；失败镜头保留原人像+TTS，继续下一镜。
- 生成完成写回 `params.src/startFromSec=0/generatedAssetId/lipSync=true`，并保留 `lipSyncStartFromSec` 作为底片入点/缓存键；asset provenance 记录 `enhancedBy/consentId/generatedForItem`。
- 图片底片短于全片时自动循环到全片时长；talking 镜 `startFromSec` 连续递增，第二镜起不回到 0。
- 只有选中镜头会产生 API 费用；相同人像+音频+时长的多个镜头复用同一生成资产。


### 素材库（2026-12-04）

```http
GET  /api/assets?kind=image,video
POST /api/assets?filename=person.jpg&kind=image
```

- `GET` 扫描 `data/assets` 的 avatar/video/broll/still/vo/bgm，返回 `{assets:[{id,url,name,type,sizeBytes,folder}]}`。
- `POST` body 为二进制；`kind=image|video|audio` 可选（缺省按扩展名）；存入 `assets/still` / `assets/avatar` / `assets/vo`。
- 新建数字人口播页用该接口做素材选择；上传图片后走万相 i2v，上传视频可直接作为底片。

### 渲染质量选项（2026-12-04）

`POST /api/render` body 新增 `quality`：

- `1080p`（默认）：按文档尺寸输出。
- `720p`：`scale=2/3`，9:16 输出 720×1280、16:9 输出 1280×720；缓存按 scale 分目录。
- 适用：数字人 i2v 源为 720P 时推荐；3s 视频镜实测 1080P 257s → 720P 179s（1.5 核容器）。


### 系统自检（2026-12-04）

`GET /api/system`：返回平台/CPU/cgroup/内存/磁盘、`checks`（node/ffmpeg/ffprobe/remotion-browser/data-dir/key/disk）、`render` 配置与 `dataDir`。密钥只返回 `configured/missing`，不返回值。


### P8 ingest 增强（2026-12-04）

```http
POST /api/ingest/video?filename=...&enhance=audio,stabilize
```

- `enhance=audio`：`highpass + afftdn + loudnorm(-16 LUFS)`；增强后的 wav 同时用于 ASR 与原声资产。
- `enhance=stabilize`：`vidstabdetect` + `vidstabtransform` 两遍防抖，新视频资产替换原片引用。
- 响应新增 `warnings`、`enhancements`（如 `video:vidstab`、`audio:afftdn+loudnorm`）。
- 文档 asset provenance 分别记录 `enhancements`；原片仍保留。


### P8 独立资产增强（2026-12-04）

```http
POST /api/enhance
{
  "docId": "doc_1",
  "assetId": "vo_xxx",
  "ops": ["denoise", "loudnorm"],
  "replace": false,
  "baseVersion": 2
}
```

- 视频 ops：`stabilize` / `denoise` / `sharpen`；音频 ops：`denoise` / `loudnorm` / `gate` / `deesser` / `eq`。
- 默认 A/B：产出 `assets/enhanced/*` 新资产并加入文档（新版本），不改引用；编辑器可批量多选。
- `replace:true`：更新文档引用（audio assetId/src、composite src、source.assetId、project.avatar.assetId），原资产保留。
- 返回 `{version, assetId, src, enhancements, warnings, metrics?}`；A/B 也会落新版本（只加资产，不替换引用）。视频 metrics 含 `videoSsim`，音频 metrics 为噪声底 best-effort。


### P8 批量增强后台任务（2026-12-04）

```http
POST   /api/enhance/batch
GET    /api/enhance/jobs/:id
DELETE /api/enhance/jobs/:id
GET    /api/enhance/jobs
```

```json
{
  "docId": "doc_1",
  "assetIds": ["src_x", "vo_y"],
  "ops": ["denoise", "loudnorm", "stabilize"],
  "replace": false,
  "baseVersion": 2
}
```

- 202 返回 `{job}`；任务串行处理，每完成一个资产落一个新文档版本。
- 服务端按资产类型过滤 ops；无适用操作记失败。
- `DELETE` 取消：当前资产完成后停止，已完成版本保留。
- job：`{status,total,done,failed,current,version,ops,replace,startedAt,results[]}`；`results` 含每项 metrics/warnings/error。
- 并发：`ENHANCE_CONCURRENCY`（默认 1）全局串行；超出进队列，queued 可取消。任务列表页 `/jobs.html` 展示渲染与增强任务。
- 持久化：`data/enhance-jobs/<id>.json`；API 启动时加载，`queued/processing` 未完成项重新排队，已完成资产跳过。
- 多实例：执行前原子 claim（heartbeat 15s / stale 60s 可接管）；同一任务只由一个实例跑。取消可跨实例写 marker。
- 文档级锁：`data/enhance-docs/<docHash>.lock`；同一文档同一时刻只跑一个增强任务，其他任务排队并在 1.5s 后重试。
- 外部队列：默认共享文件（`data/enhance-jobs/`）；设置 `ENHANCE_REDIS_URL`/`REDIS_URL` 后切换 Redis 存储/队列/claim/文档锁，跨主机无需共享盘。
- Redis 队列：`XADD maicut:enhance:stream`；消费组 `maicut:enhance:group`，`XREADGROUP` 投递；**任务 done/failed/canceled 后才 XACK**；崩溃遗留 pending 由 `XAUTOCLAIM`(60s) 接管。实例用 claim/文档锁兜底幂等。


### P8 增强队列监控（2026-12-05）

`GET /api/enhance/queue`：

```json
{
  "backend": "redis",
  "jobs": { "total": 3, "queued": 1, "processing": 1, "done": 1, "failed": 0, "canceled": 0 },
  "queue": {
    "backend": "redis",
    "streamLength": 12,
    "pending": 1,
    "consumers": [{ "name": "instance-a", "pending": 1 }],
    "messages": [{ "id": "1730-0", "consumer": "instance-a", "idleMs": 3200, "deliveries": 1 }]
  }
}
```

文件后端返回 `streamLength:null, pending:0`。`/jobs.html` 顶部展示 backend/pending/stream/pending 明细。


### 砚坪乐模型规格回写 `/api/yp-spec`（2026-12-07）

给 `web/MAIBuild.html` 用：用户在页面里改摆件（位置/旋转/尺寸），保存后落成 JSON，代理读它做下一版。

| 方法 | 说明 |
|---|---|
| `GET` | 返回 `{baseHash, savedAt, savedAtLocal, hash, bytes, spec}`；没有则 404 `YP_SPEC_NONE` |
| `POST` | body `{baseHash, spec}`；校验 `spec.园区` 存在，否则 400 `YP_SPEC_INVALID`；>32 MB 返回 413 |
| `DELETE` | 把 latest 归档到 `history/applied-<时间>.json`，返回 200 `{ok, archived}`；无则 404 |

- 落盘：`data/yp-spec/latest.json`（原子写 tmp+rename；上一版自动挪 `history/`，保留 20 份）。
- `baseHash` = 页面内嵌规格的 sha256 前 16 位（构建期注入 `data-hash`）。页面加载时只认 `baseHash` 与本构建一致的修改，
  避免重建后被旧修改悄悄覆盖。
- 目录可用 `YP_SPEC_DIR` 覆盖；实现 `src/server/user-spec.ts`。


### 请求来源闸门 + 限额（2026-12-14 安全审计）

| 规则 | 行为 |
|---|---|
| `Host` 不在白名单 | 403 `HOST_NOT_ALLOWED`（默认只认 localhost / 127.0.0.1 / [::1]；`MAICUT_ALLOWED_HOSTS=a.com,b.com:8902` 加白，防 DNS rebinding） |
| `Origin` 与 `Host` 不同源且不在白名单 | 403 `ORIGIN_NOT_ALLOWED`（浏览器带 Origin 的跨源请求一律拒） |
| 无 `Origin` | 放行（curl / 脚本 / 同源导航） |
| `Content-Type: application/json` 请求体 > `MAICUT_MAX_JSON_MB`（默认 64） | 413 `PAYLOAD_TOO_LARGE` |
| 不再输出 `Access-Control-Allow-*` 通配头 | 同源页面本来就不需要 CORS |

实现：`src/server/guard.ts`。**公网/隧道访问前请自行加 token**（见 `docs/安全与健壮性审计-20261214.md`）。

### 回收站 `/api/trash`（2026-12-14）

`DELETE /api/doc/:id` 现在是**软删除**（整份搬进 `data/trash/<id>-<ts>/`，含 `doc.json` + `history/` + `meta.json`），返回 `{deleted, trash:true, restorable:true}`。

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/trash` | `{items:[{trashId,id,name,deletedAt,version,shots,durationSec,aspect}]}`，按删除时间倒序 |
| `POST` | `/api/trash/:trashId/restore` | → `{id, restored:true, renamed}`；原 id 被占时自动分配新 id、名字加「（已恢复）」；历史版本一并恢复 |
| `DELETE` | `/api/trash/:trashId` | 彻底删除（不可恢复） |

临时文档（B-roll 预览）走 `deleteDoc(id,{trash:false})` 不进回收站。作品页工具栏有「回收站」入口（恢复 / 彻底删除）。
