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
- `GET /api/transitions`：19 种类型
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

### 移动 item（2026-12-03）
- `POST /api/doc/:id/move-item` `{ baseVersion, itemId, from }`：移动音频/字幕起点；composite 拒绝

### 工程管理（2026-12-03）
- `PATCH /api/doc/:id/meta` `{ name }`：重命名（≤40 字）
- `DELETE /api/doc/:id`：删除文档及版本历史

### 任务取消（2026-12-03）
- `DELETE /api/jobs/:id`：取消排队或渲染中的任务（渲染中会 kill 子进程）
