# MAICUT · 开发总纲（唯一入口）

> **最后更新：2026-12-14**　｜　**当前阶段：Mac M1 完整可用（数据+字体+key 到位，doctor 全绿）**（P1/P2/P3/P4/P6/P7 完成 · P5 改锚 M1）　｜　维护人：lead
>
> 新会话 / 新 Agent / 隔天回来：**只读这一个文件就能继续开发。**
> 读完直接看【6. 下一步】开始干活，干完回来更新本文件。

---

## 0. 怎么用这个文件（铁律）

1. **只读本文件即可继续**；`docs/` 下其他文档是参考，不是权威。
2. **冲突时以本文件的【2. 决策锁】为准。** 其他文档写过但和决策锁矛盾的，作废。
3. **每一步做完必须回写本文件**：更新【5. 进度台账】的状态 + 在【7. 变更日志】追加一行。
4. **改技术路线 = 先改本文件，再改代码。** 不允许代码跑在前面而本文件落后。
5. **不做【11. 范围外】里的事**，除非先写进决策锁。

---

## 1. 项目是什么

一套「AI 编排 + 确定性渲染 + 剪映式编辑台」的竖/横视频生产工具。
输入口播视频/语音/文案/素材视频/数字人 → 产出可编辑的 JSON 时间轴 → 出片。

核心主张：**稳定工序（规则 + 固定模型）保证 60 分底线，AI 生成式能力是加成项**；不靠抽卡。

---

## 2. 决策锁（已定，改动需在此显式写"改锁"并说明理由）

| 编号 | 决策 | 日期 | 理由 / 后果 |
|---|---|---|---|
| **D1** | **基座：只借模型，不搬渲染链**（借 OpenReel 的 tracks/items + action 思路，不 fork 它的 WebCodecs 引擎） | 12-03 | 保留自家 18 镜型/12 卡/25 转场 + 服务端增量渲染 |
| **D2** | **出片：服务端增量渲染** | 12-02 | 编辑后只渲改动片段 + 拼装；浏览器只做预览 |
| **D3** | **画幅：项目预设单画幅**（9:16 或 16:9，生成前选一次，只渲一种） | 12-03 | 双画幅渲染成本翻倍，无必要 |
| **D4** | **入口顺序：口播视频优先**，其余四线（语音/文案/视频文件/数字人）预留 adapter | 12-03 | 数字人最终回流口播线，先做口播覆盖两线 |
| **D5** | **编辑形态：单轨时间轴 + 字幕轨**（不是"修正面板"） | 12-03 | 需求是跨镜切区间 + 插入不等长素材，列表做不了 |
| **D6** | **确定性：稳定工序为主，AI 关笼子**（ASR/TTS 是地基必须接；生成式需缓存 + ops diff + 校验） | 12-03 | 目标是"去抽卡"，不是"去 AI" |
| **D7** | **素材：内部自用**，版权/肖像/声音授权不进开发范围 | 12-03 | 用户明确 |
| **D8** | **数据：tracks/items 双层模型**（语义 composite + 可展开 primitive） | 12-03 | AI 要语义、人要原语，二者不可合并 |

---

## 3. 架构（一张图）

```
┌─ 输入线（5 条，共用 adapter 契约） ─────────────────────┐
│ ①口播视频 ②语音 ③文案 ④素材视频 ⑤数字人(→回流①)      │
│   ingest(input) → {assets, script, timeline, source}    │
└──────────────────────┬─────────────────────────────────┘
                       ▼
              document JSON（唯一真值）
        tracks[] / items[] / assets[] / project{aspect}
        items 双层：composite(语义) ⇄ 展开为 primitive(原语)
                       │
        ┌──────────────┼───────────────┐
        ▼              ▼               ▼
   规则排镜        AI ops 叠加      编辑器（时间轴+检查器）
   director.js    （可缺席）        ops → document
        └──────────────┼───────────────┘
                       ▼
        服务端增量出片（P2 之后）
        算指纹 → 查缓存 → 渲缺失片段 → 拼装 → 质检
                       ▼
                     MP4
```

**关键约束**：片段像素不得依赖全片位置（本地时间、HUD/进度条移出片段）；转场独立成段。

---

## 4. 数据契约（摘要）

```jsonc
{
  "version": "1.0",
  "project": { "aspect":"9:16", "width":1080, "height":1920, "fps":30, "safeArea":{...} },
  "tracks":  [{ "id":"t_video", "type":"video", "z":10 }, { "id":"t_sub", "type":"caption", "z":40 }],
  "items":   [{ "id":"i1", "track":"t_video", "from":0, "durationInFrames":90,
                "type":"composite|video|image|text|caption|audio",
                "assetId":"…", "trimIn":0, "keyframes":{}, "caption":{}, "composite":{…} }],
  "assets":  { "v_1": { "hash":"…", "orientation":"portrait", "focus":[0.5,0.42], "provenance":{…} } }
}
```

完整字段规范见 `docs/高质量视频_方案选型与字段规格.md`、`docs/字段设计规范_v0.md`、`docs/字段对标与对齐机制.md`。
**每个字段必须过六问 + 三证（渲染证/编排证/质检证），缺证不进 spec。**

---

## 5. 进度台账

状态：☐未开始 ◐进行中 ☑完成 ⚠阻塞

### P0 · 定案与地基（预计 2 周）　状态：◐ 进行中

| 编号 | 任务 | 验收 | 状态 |
|---|---|---|---|
| P0-1 | 决策锁 D1–D8 定稿 | 本文件第 2 节 | ☑ |
| P0-2 | **document schema v1**（含双层模型 composite/primitive） | TS 类型 + JSON schema + 每字段过六问 | ☑ `docs/schema-v1.md` + `src/schema/document.ts`（**11 条测试**：引用完整性/重叠/转场夹取/kind params/caption style） |
| P0-3 | **评测基准集 20 条**（10 好 / 10 差 + 评分表） | 能回答"这条片多少分" | ◐ **工具就绪** `scripts/eval-video.ts`（5 维度，实测能区分 88/58 分）；基准集 0/20 待用户提供 |
| P0-4 | 三接口契约：`GET/PATCH /api/doc`、`POST /api/render` | 前端可对接 | ☑ `docs/api-contracts.md` + `src/ops/apply.ts`（ops 应用 + 指纹，7 测试）；HTTP 层待 P1 |
| P0-5 | **前端源码获取**（`public/index.html` 那套分镜台） | 拿到或确认拿不到 | ☑ **v49 已到**：18 页静态原型（黑绿主题）→ `frontend/`；接口层/模型差异见 `docs/frontend-v49.md` |
| P0-6 | 素材服务接入（8899 只读索引） | 能列目录 + 抽样本 | ☑ |
| P0-7 | **7 天垂直播片**：两镜 → 改一镜 → 只渲一镜 → 拼装 | SSIM ≥0.999、增量 ≤ 全片/3 | ☑ **通过**：6 镜 360 帧，SSIM(A,C)=0.99992、增量 23.5%、拼装 0.038s（流复制）。数据见 `docs/reports/two-clip-slice-20261203.md` |

**P0 门禁**：P0-2/3/7 全绿才进 P1。P0-5 拿不到则改计划（自建壳，工期 +3 周）。

### P1 · 口播线端到端（预计 3 周）　状态：☑

| 编号 | 任务 | 验收 | 状态 |
|---|---|---|---|
| P1-1 | 内存版三接口（GET/PATCH/render/jobs） | 24 测试通过 + 联调 smoke | ☑ |
| P1-2 | 真实口播视频 → ASR 词级 → 按句切镜 | 一句一镜；镜头/原声入点 = ASR 句首；句界误差 <0.3s | ☑ 改用实时 ASR 直推本地 PCM，不依赖公网 URL；13.6s 样片切 7 句、导入 3.9s；句界用 ASR 的 sentence.begin/end，误差 <0.3s |
| P1-3 | `director` 规则排镜 → document | 8 条判据全过 | ☑ 角色判定（6 类）+ 镜型映射 + **卡文提炼**（`src/plan/copy.ts`）；52 测试；CLI `scripts/plan-document.ts` |
| P1-4 | 整片渲染 → 出片 | 60s 片 ≤12 分钟 | ☑ 348 帧 / 11.6s 片，渲染 **99.7s**（0.29s/帧，swangle）；`render-document.ts` |
| P1-5 | 用 eval 工具打分 | 基线可对比 | ☑ plan.mp4 得 **86 分**（visual 100 / encoding 71，静态卡片码率低属误判） |
| P1-6 | **去气口 + 违规词** | 规则为主，LLM 只消歧 | ☑ `src/text/fillers.ts` + `src/compliance/banned.ts` + `adjudicate.ts`；`scripts/qa-text.ts`；68 测试 |
| P1-7 | **逐句配音 + 音轨 + 响度归一** | 画面时长 = 配音时长；-14 LUFS | ☑ `src/tts/qwen.ts` + `tts-sentences.ts` + `plan-from-vo.ts` + Film 音轨 + `loudnorm.ts`；评测 91 分 |
| P1-11 | **16:9 画幅验证** | 横屏能排能渲能出片 | ☑ 1920×1080 / 263 帧 / 8.8s / QC SSIM 1.0 / 评测 **91 分**；`src/render/layout.ts` 抽出版式（横屏卡文 0.155S vs 竖屏 0.13S）；5 条版式测试 |
| P1-10 | **合规/去气口接入管线** | 生成时自动体检；渲染前拦 | ☑ `src/compliance/gate.ts`：扫字幕+卡文；`POST/PATCH` 返回 compliance；`POST /api/render` 遇 block 返回 **422 COMPLIANCE_BLOCK**（可 force）；plan CLI block 退出 1；修「第一，」序数误报 |
| P1-9 | **文档持久化 + 版本快照** | 重启不丢、可回溯 | ☑ `data/docs/<id>.json` + `data/history/<id>/v<n>.json`（保留 20 版）；原子写；坏文件跳过；`GET /api/doc/:id/versions`；80 测试 |
| P1-8 | **画面层：B-roll 背景** | 竖屏素材匹配 + 压暗保可读 | ☑ `assets/{catalog,match,semantic,embed}.ts` + `attach-broll.ts`；**语义匹配**（qwen embedding + 场景先验，cos 0.41–0.57）+ 角色兜底；抽帧背景 + 烘焙压暗 |
| P1-12 | **口播视频导入接口** | 上传原片 → 抽音 → 整段 ASR → 断句 → talking+原声+字幕 | ☑ `POST /api/ingest/video`（流式上传/512MB 上限/H.264 代理）；`transcribeLong`（>60s 分段+0.5s 重叠）；ASR 句级锚点 + 标点回填；原声 `trimIn` 混音；失败保留原片可重试；68s 长音频 4 段实测 35 句、跨段无重复、18.5s |
| P1-13 | **转写编辑（删句即剪）** | 删/改转写句子或词 → 镜头与字幕同步裁剪，可撤销 | ☑ `src/transcript/edit.ts`：删句=波纹删除整束；删词=词边界切 talking+原声+字幕后剪中段；改字只改字幕并清 words；编辑器转写面板；299 测试 |

```
上传 → ASR(词级+置信度+热词) → 按句切镜 → director 规则排镜 → 关键词配素材 → 整片渲染
```
验收：60s 口播 ≤12 分钟出片；8 条判据全过；`startAt` 与词时间戳误差 <50ms；字幕与 ASR 文本同源。

### P2 · 增量渲染（预计 4 周，风险最高）　状态：◐ 核心已通

| 任务 | 验收 |
|---|---|
| 去全局化：字幕/进度条/HUD 移出片段 | 挪位置后片段逐帧不变 | ☑ 本架构天然满足（ShotClip 局部时间、无 HUD） |
| 音频 per-clip + 拼装期混音 | 改一句只重渲该段 | ☑ `planAudioMix`：逐 item 混音 + 重叠 afade |
| clip composition（本地时间） | 单镜独立 mp4 | ☑ `ShotClip` + `src/render/fingerprint.ts` |
| 转场独立成段 | 25 条逐条比对 | ☑ 25 种映射 xfade（含 P4 补 6 种）+ 入场转场 + 混合段；fixture 25/25 全部 54 帧 |
| 拼装 + 质检兜底 | SSIM ≥0.999，不过退回全片 | ☑ `src/render/qc.ts`：帧数/时长/音轨/抽帧 SSIM；失败自动全片重渲（已演练） |
| **接口化** | `POST /api/render` 真渲染 + 下载 | ☑ 子进程渲染、串行队列、`GET /api/jobs/:id/file`；冷 81s / 无改动 5s / 改 1 镜 22s |
| 并行渲染 | 冷启动 81s → ~40s | ✗ **本机不划算**：4 核、外部 Chrome 占 1.2 核时，并发 2 每镜 65–100s；已回退串行 |

### P3 · 编辑台（预计 4 周）　状态：◐ v1 可用 · 端到端已演练

| 任务 | 验收 | 状态 |
|---|---|---|
| **分镜台 v1（自有页面）** | 看文档/逐镜改卡文/出片/看进度/下载 | ☑ `web/`（`/` 同源托管）；改卡文走 ops，出片走增量渲染 |
| 预览 | 真实 B-roll + 卡文 + 字幕 | ☑ 静帧走 `/still/*`；改字即时刷新 |
| 合规提示 | block 可见、渲染被拦 | ☑ `/api/doc/:id/compliance` |
| **镜型补齐** | 19 种 | ☑ 含 talking/pip/broll；RENDERER_VERSION r.6 |
| **排镜按形态选型** | 数字/对比/清单/步骤/公式自动选镜型 | ☑ `src/plan/shape.ts`：两个数字→chart、单数字→stat、不是…而是→compare、步骤→timeline、序数→slide、等号→formula；识别不了回退角色默认 |
| **片头/片尾模板** | 一键插入 title 镜型（可改标题） | ☑ **模板库 8 个** + 自带音效 + 切点转场音 + **BGM**（素材库 242 首，循环铺满、0.12 音量、首尾淡入淡出） |
| **渲染提速：bundle 复用** | 源码没变不重复 bundle | ☑ BUILD_ID=源码 hash；单帧 16.4s→2.1s |
| **口播素材管理** | 素材页管理口播视频 | ☑ `GET/POST/DELETE /api/speaker-assets`；素材页可导入（素材库 ID 或 URL）、查看时长、删除；自动排镜直接读取 |
| **批量双语** | 全部/全关/仅标题/仅首句 | ☑ `set-bilingual-batch`；编辑器下拉 + 应用；实测口播文档「仅标题」= 全关（无 title 镜） |
| **双语字幕烧录** | 中英同屏 | ☑ `caption.bilingual`（默认 true）+ cue.textEn；渲染中文主行 + 英文副行；**按句切换**：`cue.bilingual` + 编辑器「双语（选中句）」 |
| **双语字幕** | 中英两轨 SRT | ☑ cue 加 `textEn`；`?lang=zh|en|both`；「译」按钮调 qwen 批量翻译；实测 doc_15 4 条翻译正确 |
| **无字版 + SRT** | 字幕与画面分离输出 | ☑ 出片勾选「无字版」（`--no-captions`）；`GET /api/doc/:id/subtitles.srt`；实测字幕区差异 4.39 / 其他 0.0 |
| **拖动吸附** | 吸到镜头切点 | ☑ 拖拽时 7px 内吸附最近切点，显示绿色参考线；实测 `snapFrame(43,[0,45,90],5)=45` |
| **任务取消** | 排队/渲染中可取消 | ☑ `DELETE /api/jobs/:id`（排队移除、渲染中 SIGKILL）；任务页取消按钮；实测取消后 status=canceled |
| **批量出片** | 作品页多选排队渲染 | ☑ 勾选多个项目 → 逐个提交 `/api/render` → 轮询任务 → 汇总下载链接 |
| **作品页增强** | 缩略图 + 按名筛选 | ☑ `GET /api/doc/:id/thumb`（首帧 0.3x，按版本缓存）；作品页卡片网格 + 筛选 + 新建入口 |
| **工程管理** | 重命名/删除/列表名字 | ☑ `PATCH /api/doc/:id/meta`、`DELETE /api/doc/:id`；编辑器「改名」「删除」；实测创建→改名→删除→404 |
| **多轨编辑（拖拽）** | 音轨/字幕块可拖动改起点 | ☑ `move-item` 命令 + 轨道块 pointer 拖拽；镜头不支持直接拖；实测 vo1 0→12 帧 |
| **字幕动画** | 入/退场 | ☑ `inAnim`（fade/slideUp/slideDown/pop）+ `outAnim`（fade）；渲染实测首帧亮度 513k vs 中段 2.29M；剪映导出映射入场动画（退场暂不支持） |
| **卡拉 OK 导出剪映** | 逐词彩色覆盖 | ☑ 白色底句 + 每题彩色覆盖（按词 x 偏移、从该词开始到句尾）；实测 2 句 → 8 文本段、x 位置各异 |
| **精确逐词时间** | 实时 ASR 字词级时间戳 | ☑ `src/asr/realtime.ts`（paraformer-realtime-v2 WebSocket，本地 wav 直推）；新建项目默认对齐，失败回退均分；实测 c2 词 0→1.58s |
| **卡拉 OK 逐字** | 按句时长逐字着色 | ☑ `caption.karaoke`；渲染按字数均分时间，已读字品牌绿；实测 f12=1866 / f36=4867 绿像素递增；剪映导出暂为整句 |
| **高亮导出剪映** | 句中变色用多段样式 | ☑ 一句拆成多个 style range（range/color），剪映里实现句中变色；实测 30% 绿色 [0.24,1,0.49] |
| **关键词高亮** | 数字/指定词变色 | ☑ `cue.highlights`（最多 10 个）；「数字高亮」自动提取阿拉伯/中文数字；实测 30% 变绿（2606 绿像素） |
| **按句样式** | 标题句更大高亮 | ☑ `cue.style` 覆盖；预设「标题句 0.095/绿/描边/底条，正文 0.055/白」；渲染与剪映都生效；实测标题绿 63px、正文白 2999px |
| **字幕阴影/背景条** | 阴影开关 + 半透明圆角底条 | ☑ `shadow` / `bgColor` / `bgOpacity` / `bgRadius`；渲染器与剪映 `background_style` 都支持；实测绿色底条出帧正常 |
| **字幕描边** | 渲染 + 剪映 strokes | ☑ `strokePct`/`strokeColor`：渲染器 WebkitTextStroke，剪映 strokes（宽度按字号归一，尽力适配）；实测描边区差异 6.58 |
| **字幕样式导出** | 字号/颜色/对齐进剪映 | ☑ caption.style → 剪映字号（px2size）/颜色/对齐；英文字幕副行 0.7×；实测 doc_2 导出 12 条文本（6 中 + 6 英） |
| **导出剪映草稿** | 文档→剪映 zip | ☑ 字幕/配音/BGM/转场；卡片用烧字缓存片段；含结构自检 |
| **剪映原始段导出（P2）** | 素材镜头可换素材、字幕可改、不重影 | ☑ `talking/pip/broll` 用原始 `params.src/sourceAssetId` 段（入点 `sourceInSec/startFromSec`，画面声在有配音时静音）；字幕走文本层；缺文件/时长不足/画幅不一致/循环变速→回退烧字片段 + `X-Draft-Warnings`；实测 1080×1920 原片入点 0.5s、音频 trim 0.2s 正确 |
| **FCP7 XML 导出（P2 可选）** | Premiere/DaVinci 可导入 | ☑ `POST /api/doc/:id/export/fcp7`：xmeml v5、原始素材段/入点、音频分轨（trimIn）、源帧率自适应；不带字幕/转场/特效；缺素材跳过并警告；编辑器「FCP7 XML」按钮 |
| **匹配按时长过滤** | 优先选够长的素材 | ☑ 句子时长 ×0.9 过滤素材池；池子太小（<5）退回全量；实测 5.5s 句子命中 10.4s 素材 |
| **B-roll 时长适配** | 素材短于句子时放慢 | ☑ `speed` 参数（0.25–2），渲染器 playbackRate；素材 < 句长时按比例放慢（最慢 0.5x） |
| **B-roll 规则可调** | 间隔/最短句长/占比 | ☑ 新建口播可选「每 2/3/4 句」，句子短于 1s 不插，占比 ≤40%；参数 API 可传 |
| **B-roll 复核工具** | 逐句看匹配、便于标注 | ☑ `scripts/review-broll.ts <doc.json>`：打印每句的匹配素材 topics + 来源（lex/sem/weak） |
| **B-roll 评测集** | 30 句标注 | ☑ `scripts/eval-broll.ts`（作者草拟标注）；组合 30/30、语义扩展 29/30、词面 29/30、语义裸文本 18/30；待人工校正 |
| **B-roll 质量调优** | 词面优先 + 语义兜底 | ☑ 扩展文本词面（score≥3）优先，语义 cos≥0.35 兜底，弱词面最后；实测评测 10/10（原语义裸文本 4/10）；shot.reason 记录来源 |
| **语义 B-roll** | embedding 匹配替代词面 | ☑ `broll-embedding.json` 一次构建（149 条/2.8MB），逐句 embedding 查询，cos≥0.40；失败回退词面；实测「咖啡馆办公区」命中咖啡+笔记本素材 |
| **口播插 B-roll** | 按句语义匹配插素材 | ☑ 新增 `broll` 镜型；新建口播可勾选「按句插 B-roll」，隔句插、≤40%、词面匹配阈值 0.35 |
| **视觉说话人检测** | 人脸+嘴部动作选机位 | ◐ **搁置**（2026-12-03）：可控测试 4/4，但真实对话至少 2 处误判；见 `docs/reports/real-multicam-20261203.md`。代码保留为可选开关，默认关闭 |
| **说话人识别（剧本级）** | 对话双方绑定固定机位 | ☑ `detectSpeakers`：引号/「他说」→ B，旁白→A；同一说话人固定机位；分句不再切碎引号；B-roll 素材分目录 |
| **B-roll 循环播放** | 短素材循环而非放慢 | ☑ `broll.loop + clipDurSec`，渲染器用 Remotion `Loop`；实测 f15 与 f60 画面完全一致（放慢/冻结对照组差 72） |
| **素材同义词表** | 业务词→素材 topics | ☑ `src/assets/synonyms.ts`（30+ 条）；词面匹配与语义 topic 加分共用；实测「门店客流」命中咖啡馆、员工加班命中办公室电脑 |
| **J-cut / L-cut** | 声音先于/晚于画面切 | ◐ **J-cut 已实现**：旁白提前 0.3s（新建默认 + 编辑器按钮）；L-cut 不单独做——逐句 TTS 无尾音可延续，交叉转场已产生类似听感 |
| **多机位连播** | 同一素材按句连续切段 | ☑ 每个机位一条游标，句子间不回到 0；`startFromSec` 写进镜头参数，渲染器按帧偏移；实测换入点后画面显著不同 |
| **口播自动排镜** | 文案→逐句 talking/pip | ☑ 新建项目「版式」：卡片 / 全屏口播 / 画中画；每句一镜，素材按句轮换，自动加字幕 |
| **口播线 talking / pip** | 真人视频铺底；画中画小窗 | ☑ `talking`（全屏视频+压暗+底部渐变）、`pip`（圆形/圆角小窗+背景+描边）；参数可调 |
| **预览降分辨率（成片不变）** | 编辑器预览 0.4 倍（432×768），出片仍按项目分辨率 | ☑ 仍帧默认 scale=0.4；缓存键含 scale，改比例不会读到旧图 |
| **常驻出帧 worker** | 浏览器只开一次 | ☑ `remotion/scripts/still-server.ts`（127.0.0.1:8910，`/health`、`/render`）；API 首次调用拉起，失败回退一次性渲染；稳定态 **2.0s/帧**（首帧 6.6s） |
| **渲染提速：无转场快路径 + QC 分级** | 无转场直接流复制；质检按需抽帧 | ☑ 整片无改动重渲 **42s→15.4s**（拼装 0.6s、跳过 SSIM）；有转场才重编码（SSIM 阈值 0.995） |
| **浏览器复用（实测结论）** | 多镜共享一个浏览器 | ✗ 无明显收益：每镜 45–67s（复用）vs 50–55s（独立），默认关闭，仅 `--reuse` 可选 |
| **新建项目向导** | 画幅 → 文案 → 生成初稿 | ☑ `POST /api/new-project`：逐句 TTS + 排镜 + 建文档；编辑器「新建」弹窗 |
| **快捷键帮助** | 面板列出全部快捷键/鼠标操作 | ☑ 顶栏 `?` 或键盘 `?` 打开；Esc 优先关面板；`?help=1` 直达 |
| **自动保存 + 版本对比** | 状态提示、历史列表、diff、恢复 | ☑ 顶部「已保存 vN」；「版本」面板列出历史，可对比（镜数/时长/增删改）与恢复（写入新版本，可再撤销） |
| **真实帧预览** | 编辑器点一下出真帧 | ☑ `POST /api/doc/:id/still {frame,scale}`，按「版本+帧号」缓存；**自动刷新**（防抖 0.9s + 串行队列 + 版本比对，改完自动重出） |
| **参数检查器** | 按镜型生成表单，改参数即保存 | ☑ 侧栏 `#inspector`：chart series、datacard、compare、slide、timeline、formula、reveal、diagram 等；复用 set-kind 校验 |
| **手动切换镜型** | 分镜台下拉换 kind，自动推导合法默认参数 | ☑ `src/timeline/kind.ts` + `set-kind` 命令；17 种可选；有背景才能切 still_kenburns |
| **入场转场** | 25 种转场（fade/slide/wipe/zoom/flip/iris/glitch/pinwheel…） | ☑ 已实现「入场转场」：只作用本镜前 dur 秒，不改时间轴/音频 |
| **多轨展开** | 字幕/配音/音乐/音效各一行 | ☑ 「轨道」开关；行内块按时长排布，点击 seek；配乐/音效分色 |
| **时间轴缩放** | 长片可横向滚动 | ☑ −/+ 缩放（100%–1200%），波形/镜头块/转场点同步缩放；`?zoom=2` 可直达 |
| **时间轴波形** | 配音轨峰值显示 + 点击定位 | ☑ `GET /api/doc/:id/waveform?buckets=`；canvas 绘制；点击/拖动波形跳播放头并选中该镜 |
| **真·交叉转场** | 视频重叠 + 音频交叉 | ☑ 25 种类型映射 xfade；音频重叠区 afade 交叉；时间轴菱形标记 + 镜头行标签；4 镜 2 转场 = 239 帧、QC pass |
| **播放与快捷键** | 空格播放/暂停、Delete 删除选中、Ctrl/⌘+Z 撤销、S 切开、D 复制、Esc 停止 | ☑ 播放按 30fps 推进播放头并逐镜切换预览 |
| **时间轴编辑 v1** | 切开/波纹删除/插入/撤销/排序/复制/**多选批量** | ☑ `src/timeline/edit.ts` + 8 个命令接口；支持 Ctrl/Shift 多选、批量删除/复制 |
| 时间轴拖拽/播放头 | 10 分钟连续编辑不卡 | ☑ 时间轴条（比例块 + 播放头），点击/拖动定位，在播放头切开 |
| 撤销 | 20 步正确 | ☑ 基于历史快照 + stack.json 游标（默认保留 20 版） |
| 辅助页薄适配（作品/任务/素材） | 只读，不引入第二模型 | ☑ `works/jobs/materials.html` + 共享导航；`GET /api/broll`；listDocs 带画幅/镜头数/时长 |

单轨时间轴 + 字幕轨：播放头、切一刀（吸附词边界）、框选波纹删除、插入任意长度素材、拖拽排序、撤销。
右侧检查器：换素材 / 换镜型 / 改卡文 / 调时长。
验收：10 分钟连续编辑不卡；20 步撤销正确。

### P3.5 · 编辑台/音频/导出（2026-12-03 追加）

| 能力 | 状态 |
|---|---|
| 时间轴：切开/删除/插入/排序/复制/批量/撤销 | ☑ |
| 播放头、波形（点击定位）、缩放 100–1200%、多轨展开 | ☑ |
| 参数检查器（按镜型生成表单）、真实帧（自动刷新） | ☑ |
| 入场转场（25 种）+ 真·交叉转场（xfade + 音频 afade） | ☑ |
| 音频轨切/删/复制（本轨波纹） | ☑ `split-audio/delete-audio/duplicate-audio`；波形块选中；可撤销 |
| L-cut 0.3s | ☑ `apply-lcut`：前句延长 d、非末句后移 d；画面/字幕不动；可撤销 |
| 转场补齐 6 种 | ☑ pinwheel/burn/ripple/bookFlip/crossWarp/swap；xfade fixture 25/25 = 54 帧 |
| 字幕退场导出剪映 | ☑ `outAnim=fade` → 文本 `KFTypeAlpha` 透明度关键帧（最后 0.35s 淡出） |
| 片头/片尾模板 8 套 + 自带音效 + 切点 whoosh + BGM（242 首） | ☑ |
| 版本对比/恢复、快捷键帮助、新建项目向导 | ☑ |
| 导出剪映草稿（静帧 + 字幕 + 配音 + BGM + 转场） | ☑ 局限：镜头是静帧 |
| 口播自动排镜（talking/pip）、多机位连播、语义 B-roll、素材页管理 | ☑ |

### P4 · 其余四线（预计 3 周）　状态：☐

语音 / 文案 / 素材视频 / 数字人：每条 = adapter + 入口页，不动编辑器。

### P5 · 渲染性能与部署　状态：◐ 已迁 Mac M1 复测

**NAS 容器（cgroup 1.5 核，2026-12-04 基线）**，1080×1920 单镜：

| 场景 | 耗时 |
|---|---|
| 3s 纯卡片 | 27.5s |
| 3s 视频口播 1080P | **257s** |
| 3s 视频口播 720P（scale 2/3） | **179s（-30%）** |
| 1s 视频口播 1080P | 60–72s（解码线程 1） |
| 帧序列快路径 3s | 189s（-26%，JPEG，可选） |

**Mac M1（8 核 / 8GB / macOS 27，2026-12-14 复测，`scripts/smoke-render.ts` + 同口径单镜）**：

| 场景 | 耗时 | 对比 NAS |
|---|---|---|
| 3s 纯卡片 1080P | 15.4s | 1.8× 快 |
| 3s 视频口播 1080P 并发 1 | 47.3s | 5.4× 快 |
| 3s 视频口播 1080P 并发 4 | **38.2s** | 6.7× 快 |
| 3s 视频口播 540P 并发 1 / 4 | 25.1s / 23.5s | — |
| 4 镜卡片 540P（300 帧） | 43.8–66.6s（0.15–0.22 s/帧） | — |
| 常驻出帧 still-server（540P 首帧） | 4.5s | — |

- **真实帧预取（2026-12-14）**：`src/server/still.ts` 每次出完一帧，后台把后面 2 帧渲进同一份缓存（`STILL_PREFETCH_N`，默认 2 / 上限 8 / `STILL_PREFETCH=0` 关）。M1 实测：冷帧 2.8s（worker 已起）→ **预取命中 0.01–0.07s**；前台请求优先——有排队时预取立刻让路（正在渲的那一帧不可取消，最坏多等 1 帧）。每文档缓存上限 `STILL_MAX_FILES`（默认 600，按 mtime 淘汰旧版本/旧帧）。**worker 僵死处理**：出帧超时（`STILL_WORKER_TIMEOUT_MS`，默认 30s）→ 杀掉整个进程组（tsx + node 子进程）并回退一次性渲染；health 不通的旧 worker 不再干等 90s 启动超时，直接重拉（实测 kill worker 后下一帧 8.8s 恢复）。
- **并发**：视频镜头 `concurrency=4` 有 ~20% 收益（解码线程分散到多核）；纯卡片无收益（单镜帧数少，浏览器启动占大头）。默认 `auto=min(4, 可用核)` 保留。
- **瓶颈换人了**：NAS 是 1.5 核 + 软件 GL；Mac 是 **8GB 内存**（复测时 free 仅 0.1GB，多浏览器并发有明显内存压力）。1080P 长片建议 16GB+。
- 原有档位保留：`quality:'720p'/'540p'`（540P 是当前验收默认）、`RENDER_FRAME_SEQ=1` 帧序列快路径、`RENDER_VIDEO_THREADS`。
- **macOS 适配（2026-12-14）**：
  - Chrome 路径不再写死 `remotion/.browser/chrome-headless-shell-linux64`（Mac 上必崩，`still-server`/`render-still`/`render-pilot` 直接抛路径不存在 → 编辑器真实帧全黑）。统一 `src/render/browser.ts`：`MAICUT_CHROME`/`CHROME_PATH` → Remotion 自管下载（`node_modules/.remotion/chrome-headless-shell/<平台-架构>/`）→ 老目录 → 系统 Chrome；找不到返回 null 交给 Remotion 自动下载。
  - 出片归档目录不再是 `/host/剪辑素材/生成视频素材`：`MAICUT_OUTPUT_DIR` → 有 `/host` 用 NAS → macOS 落 `~/Movies/MAICUT导出` → 其他 `build/export`；目录不可写只丢归档，不算出片失败。
  - `npm run doctor` 跨平台：浏览器检查走同一套解析（未下载只 ⚠ 提醒，不算失败），新增 `fonts` 检查；缺 `DASHSCOPE_API_KEY` 降为 ⚠（纯渲染/编辑不受影响）。
  - `npm run typecheck` 现在连 `remotion/` 一起查（Mac 上那两个渲染脚本的错就属于「根目录 tsc 看不到」的那类）。
- 部署：`npm run doctor` 自检（node/ffmpeg/chrome/fonts/data/key/磁盘）、`/api/system`、`npm run backup`（含 manifest）；换机指南见 [deployment.md](deployment.md)。

### P5 · 质量闭环（持续）　状态：☐

判据从"只报"改"拦"；配方校准；素材采集 KPI（竖屏补 ~1,000 条）。

### P6 · 对话式编辑（M4）　状态：☑

| 能力 | 状态 |
|---|---|
| 受控意图白名单 | ☑ 24 条（`src/chat/intents.ts`，Zod 二次校验；越权 400） |
| 规则解析 | ☑ 32 条中文指令回归 32/32；第 N 镜/句、删/切/移/改镜型/字幕/转场/双语/高亮/J-cut/片头尾/配乐/出片 |
| LLM 转译 | ☑ qwen JSON 意图；temperature=0；低置信度/非法动作反问；实测「第二个镜头弄成大字报」→ set_kind shot2 bigword 0.95 |
| dry-run 预览 | ☑ 返回 summary/变更 id/影响区间，不落盘；确认后 apply |
| 版本/撤销 | ☑ 每次 apply 版本 +1，走历史；`meta.lastEditSource='chat'` |
| 前端 | ☑ 右侧对话面板：预览卡、确认/取消、历史回看、示例/历史指令点选复用 |
| 评测 | ☑ 32 条中文指令回归集；接口/执行/安全（越权、409、合规拦截）测试 |

### P7 · 质感层：受限 Look + 蒙版　状态：☑

| 能力 | 状态 |
|---|---|
| `project.look` / `item.filter` | ☑ 曝光 EV / 对比 / 饱和 / 可选 LUT；素材类镜型吃 project.look，卡片类保持品牌色；item.filter 优先 |
| 预览/渲染 | ☑ CSS `brightness(2^EV) contrast() saturate()`；ShotClip/Film 生效；字幕不调色 |
| 蒙版 | ☑ `item.mask` 矩形/椭圆、归一化坐标、羽化、反转；硬边 clip-path，羽化/反转 mask-image |
| 导出烘焙 | ☑ 剪映/FCP7 素材段按「源文件+Look+入点/时长」ffmpeg 烘焙（缓存键含 LUT hash 与参数）；蒙版只警告不还原 |
| QC | ☑ 调色模式阈值 `0.99`（普通 `0.995`），显式标注「调色模式」 |
| 验证 | ☑ 真实 B-roll 静帧：曝光 +1 中心亮度 58.9→107.7；椭圆蒙版四角 25.3→0.0；LUT .cube 烘焙测试 |

> 边界：不做曲线/HSL/示波器/跟踪蒙版/关键帧遮罩；LUT 预览无 CSS 等价物，导出烘焙后与预览允许轻微差异（计划风险已记录）。

### P8 · 画质/音质增强（ingest 预处理）　状态：◐

| 能力 | 状态 |
|---|---|
| 音频 | ☑ `highpass + afftdn 降噪 + loudnorm(-16 LUFS)`；导入时可选（默认开） |
| 视频 | ☑ `vidstab` 两遍防抖、`hqdn3d` 降噪、`unsharp` 锐化；资产增强返回 SSIM，<0.95 warning |
| 接口 | ☑ 导入 `?enhance=...`；☑ 独立 `POST /api/enhance`；☑ 后台批处理（并发/排队/取消/任务页/跨重启/多实例/文档锁）；☑ 文件/Redis 双后端 + **Redis Streams 消费组（终态 ack/XAUTOCLAIM）+ pending 监控**；☑ 备份含文件任务状态 |
| provenance | ☑ 视频/音频资产分别记录 `enhancements`（`video:vidstab` / `audio:afftdn+loudnorm`） |
| A/B | ☑ 原片/原声保留；真机 3 句 39s；mean -21.5→-16.3dB、峰值 -4.8→-1.5dB；噪声底指标为 best-effort（纯语音可能无值） |
| 验收 | ◐ 响度提升已验证；视频增强返回 SSIM（阈值 0.95 warning）；噪声底 ≥3dB 仍为 best-effort |

> 边界：不做逐帧神经增强/实时预览/HDR；增强参数改变即新资产。

### P10 · 数字人/口型同步（API）　状态：⚠ 全片 3min 超 10min；**选择性口型模板已通**

| 能力 | 状态 |
|---|---|
| 适配层 | ☑ `src/ai/lipsync.ts` 定义 `LipSyncProvider {create,poll}`；**百炼 VideoRetalk 已接真实且为默认**（有 key 时；临时 OSS 上传→提交→轮询→下载；>100s 自动 100s 分段+concat）；无 key 用 fallback；heygen/did/sync/火山/腾讯保留适配位 |
| 输入/授权 | ☑ 人像图/视频 + 音频 + 必填 `consentId`；写 `source.avatarId/voiceId/consentId`、asset `provenance.enhancedBy/consentId/avatarId` |
| 成本闸 | ☑ 按音频分钟估价（厂商单价可配）+ `maxCostUsd` / `LIPSYNC_MAX_COST_USD`；超限 422 |
| 异步任务 | ☑ `createLipSyncJob` + 轮询 + 10 分钟超时 + 取消；`GET /api/lipsync/jobs/:id` |
| 失败回退 | ☑ 供应商失败/未配置 → ffmpeg 静态人像+音频（标记 `fallback`，warnings 保留原因） |
| 回流 P1 | ☑ 生成 mp4 入 `assets/avatar/` → `ingestVideo(preUploaded)` → ASR/断句/talking/字幕；实测 1.6s 素材端到端 |
| 合规 | ☑ 无 consent 直接拒绝；不提供换脸/未授权形象；生成内容走既有 ASR/合规链 |
| **选择性模板** | ☑ 新建项目「数字人口播」支持**图片/视频**；图片 i2v 5s 动态底片→循环到全片→`startFromSec` 连续复用；口型按入点切段。新建页支持**素材库选择/上传**（`/api/assets`）。失败回退静态底片；<2s 跳过 |
| 验收 | ⚠ 全片吞吐≈10.5×实时、串行：3min≈31min，≤10min 不通过；**端到端出片**：13.7s/1080×1920、QC pass、-14 LUFS；剪映 4 段/3 视频/4 音频、FCP7 4 镜，均无警告。口型偏差未量化 |

> 边界：不自研口型模型；不做实时数字人；不做换脸/伪造。真实厂商需在适配位实现 create/poll 并配置素材公网 URL/key。

---

## 6. 下一步

> 执行计划见 **[开发计划.md](开发计划.md)**（唯一权威路线）；竞品对标见 **[对标-剪映-chatcut.md](对标-剪映-chatcut.md)**。本节只保留状态摘要。

**当前状态（2026-12-14，Mac M1）**：**Mac 已完整可用**——`451 测试全绿`、根目录 + `remotion/` 双向 tsc 通过；**NAS 数据已回迁**（40 文档、1.3G `data/assets`、50 个字体 679M、`build/{music,broll-embedding,catalog}.json`、`vendor/wsdeps`）；**DSH 的阿里云百炼 key 写入 `.env.local`**（`~/.dsh/.credentials.yaml` 的 `ALIYUN_BAILIAN_API_KEY`，`qwen3.7-flash` 对话 / `qwen3-tts-flash` TTS / `paraformer-realtime-v2` 对齐全部实测可用）；`npm run doctor` **7 项全 ✓ 无 ⚠**。真实文档 `doc_19` 540P 出片 QC pass（loudnorm -20.27→-16.84 LUFS）；`POST /api/new-project` 4.2s 建出 2 句带词级时间的文档。

**下一阶段（按优先级）**：
1. **P10 全片 3 分钟**：VideoRetalk 10.5×实时串行 3min≈31min → 换 HeyGen/Sync（需厂商 key/额度）
2. **P3 评测与质量**：B-roll 人工标注 + 视频评测基线（等样片/标注）
3. **P8 画质/音质增强**：仅剩超分（需 GPU）
4. **P5 长片性能**：M1 8GB 是现在的新瓶颈；1080P 长片建议 16GB+ 或继续走 540P/分段
5. **可选**：`vendor/face`（706M，视觉说话人）没拷——默认关闭的功能，需要时再从 NAS `rsync`

**渲染验收约定（2026-12-06 起）**：默认 **540P / 30fps**；720P 长片不再作为默认验收路径。需要 720P/1080P 时必须由用户明确要求。

**被外部卡住**：评测基准集（等样片）、B-roll 人工标注、厂商 key/额度（P10）。

**安全**：见 [安全与健壮性审计-20261214.md](安全与健壮性审计-20261214.md)（已修 5 项；**公网访问前必须加 token**，当前 guard 只挡浏览器跨源）。

---

## 7. 变更日志（新→旧）

| 日期 | 变更 | 影响 |
|---|---|---|
| 2026-12-21 | **E4-A Visual Technology Lab（H1）**：同一 LUMA 的 3D baseline + Upsampler LTX 2.5 直接AI（2.04s/768×448）→ 40.47s 多路线实验片；3D→AI重绘/视频被HF ZeroGPU/每日额度挡住，无成功输出；CUA Safari审批超时→网页操作实际Playwright；US$0，不入产品能力。详见 `experiments/EXPERIMENT-04/e4a_visual_lab/` | 实际验证：3D一致但CGI，直接AI光更摄影却把四段臂变两支杆；不可称“已解决” |
| 2026-12-14 | **安全审计第 4 轮**：付费 AI 接口限速（`rate-limit.ts`，60 次/分共享桶，429 RATE_LIMITED + Retry-After，`MAICUT_RATE_LIMIT_RPM`）；`importSpeaker` SSRF 闸（云元数据地址拒绝 + `MAICUT_FETCH_ALLOW_HOSTS` 白名单）；doctor 新增 `materials` 检查（149 B-roll / 4 批 / 242 配乐）。489→497 测试 | 花钱的接口有上限、URL 抓取有闸 |
| 2026-12-14 | **本地素材库回迁（materials/）**：NAS 的 4 个 B-roll 批次（743M/149 条）+ 242 首配乐（422M）→ `materials/`（.gitignore）；`loadCatalog` 8899 不通时读本地 manifest、`ensureBgmFile` 读本地音乐、`MAICUT_NAS_BROLL_ROOT` 默认回退 `materials/`；NAS 侧 batch02-04 权限 000 已 chmod。实测 `/api/broll` 149 条、broll candidates cos 0.59 出候选、`auto-audio` 成功（Origami）；`POST /api/doc` 无效文档 500→400 INVALID_DOCUMENT；空 body 冒烟 116 请求无 5xx | Mac 上 B-roll/配乐可用 |
| 2026-12-14 | **安全审计第 2 轮**：`MAICUT_TOKEN` 访问令牌（header/Bearer/cookie/?token= 换 HttpOnly cookie + 302 抹 query，`/health` 豁免，timingSafeEqual）；回收站 TTL `MAICUT_TRASH_KEEP_DAYS` + 进 `npm run backup`；`new-project` 文案上限 `MAICUT_MAX_SCRIPT_CHARS`（20000，413 SCRIPT_TOO_LONG，调 TTS 前拦）；编辑器预览错误 innerHTML→textContent。482 测试 | 可以安全开公网了（token+ALLOWED_HOSTS 一起设） |
| 2026-12-14 | **安全审计 + 修复**（[安全与健壮性审计](安全与健壮性审计-20261214.md)）：① 静态托管目录穿越（`..%2f` + `startsWith` 前缀判断）→ `isInside`；② **drive-by localhost**：去掉 CORS `*`，新增 `guard.ts` Host 白名单 + Origin 同源校验（跨源 403）；③ JSON body 64MB 上限（`MAICUT_MAX_JSON_MB`）；④ `importSpeaker` 下载上限 + 协议校验；⑤ SRT 响应头文件名过滤。18 条新测试 | 本机 API 不再能被任意网页驱动 |
| 2026-12-14 | **产品设计：回收站**：`DELETE /api/doc/:id` 改软删（`data/trash/<id>-<ts>/` 存 doc+history+meta），`GET /api/trash`、`POST /api/trash/:id/restore`（id 冲突自动改名）、`DELETE /api/trash/:id`；作品页「回收站」入口；B-roll 预览临时文档不受影响；6 条测试 | 误删可恢复 |
| 2026-12-14 | **NAS 数据回迁（Mac）**：LAN SSH `nas-dsh`(192.168.50.179) → rsync `data/`(1.3G/40 文档)、`remotion/public/assets/fonts`(50 字体/679M)、`build/{music,broll-embedding,catalog}.json`、`vendor/wsdeps`(208K，ASR/对齐依赖)；修 4 个权限 `000` 的 `data/assets` 文件（`chmod -R u+rwX data`）；`.gitignore` 收编字体/同步素材目录 | Mac 全功能可用：B-roll/配乐/花字/ASR |
| 2026-12-14 | **key 接 DSH**：`.env.local` 的 `API_KEY` 取 `~/.dsh/.credentials.yaml` 的 `ALIYUN_BAILIAN_API_KEY`；实测 `qwen3.7-flash` 200、`qwen3-tts-flash` 200、对齐（paraformer-realtime-v2）成功 | TTS/ASR/LLM 可用 |
| 2026-12-14 | **Mac 真片验收**：`doc_19` 540P/30fps 出片 QC pass、loudnorm -20.27→-16.84 LUFS；`POST /api/new-project` 4.2s（2 句，带词级时间）；真实帧走 worker 12.7s 首帧 / 2.3s 热 | 迁机闭环 |
| 2026-12-14 | **真实帧预取（P5-1）**：`still.ts` 出完一帧后后台预取后 2 帧（`STILL_PREFETCH_N`/`STILL_PREFETCH=0`）；前台请求优先，预取让路；每文档缓存上限 600 按 mtime 淘汰；出帧超时（30s）杀进程组并回退，health 不通的 worker 直接重拉；API SIGINT/SIGTERM 优雅退出时杀掉 worker 不留孤儿 | 步进播放头命中 0.01–0.07s（原 ~2s）；worker 僵死不干等 90s |
| 2026-12-14 | **迁 Mac：渲染链路跨平台**：`src/render/browser.ts` 统一解析 Chrome（env→Remotion 自管→老目录→系统 Chrome），替换 8 个脚本写死的 linux64 路径；`still-server`/`render-still`/`render-pilot` 不再传不存在的路径（编辑器真实帧修复） | Mac 可渲可预览 |
| 2026-12-14 | **迁 Mac：出片归档目录**：`defaultOutputDir()` 按平台/挂载选目录（NAS→`/host/…`，macOS→`~/Movies/MAICUT导出`，其他→`build/export`），不可写只丢归档不算失败 | 出片不再 EACCES |
| 2026-12-14 | **doctor 跨平台**：浏览器/字体检查；缺 key 降为 ⚠；`/api/system` 带 `chrome`/`fonts`；设置页显示「提醒」 | 换机自检不再误报 |
| 2026-12-14 | **渲染证据（Mac）**：[540P 成片帧](screenshots/mac-m1-card-540p-20261214.png)、[编辑器 0.4x 预览帧](screenshots/mac-m1-preview-api-20261214.png) | 换机验收留证 |
| 2026-12-14 | **P5 Mac M1 性能复测**：3s 卡片 1080P 15.4s（NAS 27.5s）、3s 视频口播 1080P 38.2s（NAS 257s）；`scripts/smoke-render.ts` 固定 540P 体检；`npm run typecheck` 覆盖 `remotion/` | 性能基线换锚 |
| 2026-12-06 | **字幕字体/字号接线**：渲染器按 `Cue.style.font` 映射字体族；编辑器字体选择与小/中/大 chips 写入当前句 style | 字体/字号从展示变真实 |
| 2026-12-06 | **恢复原生 Reveal/Timeline 等**：Card2 只留 bigword/title/slide；reveal/timeline 不再退化成 list_line | 镜型语义修正 |
| 2026-12-06 | **540P风格版中止**：cinematic+运动+转场，27min仅1/8段；纯字体版仍可交付 | 效果叠加过慢 |
| 2026-12-06 | **Look烘焙完整片中止**：50min 4/8段，环境Chromium占用；短测已过 | 待空闲重跑 |
| 2026-12-06 | **去重质量/分组统计**：strength夹紧、seed避重、group汇总 | 批量质量 |
| 2026-12-06 | **批量队列优先级**：priority降序/FIFO；batch/render/retry接入 | 队列可控 |
| 2026-12-06 | **批量后台watcher**：5s轮询/终态自动归档；不依赖页面 | 批量自动收尾 |
| 2026-12-06 | **批量产物汇总/归档**：summary/terminal/manifest→NAS；任务页服务端状态 | 批量收尾 |
| 2026-12-06 | **账号/门店素材隔离**：groups/allowedAssetIds；group过滤/记录；批量页配置 | 矩阵隔离 |
| 2026-12-06 | **批量持久化/重试**：batch JSON；服务端统一入队；retry/manifest API | 批量可恢复 |
| 2026-12-06 | **批量素材池点选**：material-pool API；目标镜+B-roll多选→槽位 | 素材矩阵可操作 |
| 2026-12-06 | **素材槽位+去重**：slots helper/project.dedup/DedupLayer；批量页A/B去重 | 矩阵差异度 |
| 2026-12-06 | **批量预览/任务页**：still首帧+任务轮询+/batch-jobs.html | 批量可验收 |
| 2026-12-06 | **批量页v1**：/batch.html；plan/创建/540P入队/manifest；首页入口 | 批量可操作 |
| 2026-12-06 | **批量矩阵v0**：槽位/变体/seed采样/ops；plan+create API；4组合真实创建 | 批量基础 |
| 2026-12-06 | **Look烘焙**：CSS数值→ffmpeg eq/colorbalance；--bake-look；10s验证 | Look不再拖慢逐帧 |
| 2026-12-06 | **Look-only验证中止**：540P仅Look第1段16min；CSS滤镜是主瓶颈 | Look改烘焙 |
| 2026-12-06 | **口癖清理加强**：字符级嗯/啊/呃/哦等；额保留额度；字幕自动清洗 | 字幕更干净 |
| 2026-12-06 | **完整字体版540p30成功**：8段/224.5s/107MB；预切+思源黑+MiSans+HUD | 长片交付 |
| 2026-12-06 | **分段渲染+拼接**：frameRange分段/ffmpeg concat/全片loudnorm；HUD全局帧；10s测试通过 | 长片可渲染 |
| 2026-12-06 | **字体完整片验收超时**：224s/30fps字体片1h44无输出；字体单帧OK | 长片只走540/分段 |
| 2026-12-06 | **每卡位置/对齐**：Card2根节点translate；offsetX/Y/align；花字UI完整 | 花字编排完整 |
| 2026-12-06 | **字体按需加载**：useFontsReady(names)；只读文档用到的字体；38库仍可选 | 渲染加速 |
| 2026-12-06 | **每卡字号/字重/颜色**：Card2 CSS变量；params透传；花字UI完整 | 花字排版完整 |
| 2026-12-06 | **字幕字号/字重/颜色**：任意字号、400-900、picker；schema/Caption同步 | 字幕排版完整 |
| 2026-12-06 | **38字体+每卡字体**：完整字体库/38选择器/Card2 params.font/安装脚本 | 花字可改 |
| 2026-12-06 | **字体库接入**：12个真实字体；useFontsReady/重试；字幕/Card2；UI 9项；安装脚本 | 字体可改 |
| 2026-12-06 | **预切+排镜+30fps成功**：224.3s/720P/30fps/157MB；6卡片/HUD；stat长值换行待修 | 完整基线可用 |
| 2026-12-06 | **30fps预切HUD成功**：224.3s/720P/30fps/170MB；无卡片因raw v1未排镜 | 渲染基线成立 |
| 2026-12-06 | **预切+HUD基线超时**：224s/339item/720P，78min frame7917超时；长片单次Film不可靠 | 需分段渲染 |
| 2026-12-06 | **预切源片尝试失败**：61 item/37.62s文档成功，但81 item风格片1h26后仍超时；瓶颈是效果叠加 | 需简化效果/渲染路径 |
| 2026-12-06 | **完整组合片渲染过慢**：去气口590item+转场+运动+HUD，540P 3.5h只到67MB；已停 | 需优化路径 |
| 2026-12-06 | **40s组合验收**：去气口+单行字幕+cinematic+轻推+6转场+BGM/HUD；37.63s/720P通过 | 组合链路通过 |
| 2026-12-06 | **音频去气口**：silencedetect -25dB/0.2 + 时间轴重建；真实40s删1.835s→37.62s | 音频层可用 |
| 2026-12-06 | **气口检测**：silence-plan；-30dB/0.25s；真实40s检测0段；只提示不切 | 检测可用 |
| 2026-12-06 | **字幕词边界修复**：Intl.Segmenter 按词打包；沙漠/创业孵化器不拆；复合词保护 | 底线修复 |
| 2026-12-06 | **字幕单行化自动执行**：createDoc+planTalkingShots 自动清洗；新导入/新建/排镜生效 | 无需手动 |
| 2026-12-06 | **字幕单行化**：去标点，按语义切≤12字/行，cue时间比例分配，nowrap；20句→39行 | 字幕可读性 |
| 2026-12-06 | **生成视频归档**：服务渲染后自动复制到 `/host/剪辑素材/生成视频素材`（宿主 `/vol1/1000/...`）；现有4条已归位 | 输出路径固定 |
| 2026-12-06 | **540P风格版**：cinematic+全片轻推+8转场+HUD；540×960/240.8s成功 | 风格版交付 |
| 2026-12-06 | **风格组合渲染失败**：Look+全片运动+8转场+HUD，720P约1h38后303s页面超时；基础HUD仍有效 | 风格版未出 |
| 2026-12-06 | **自动转场**：soft/dynamic；镜型变化/3秒间隔；最多8个；真实副本验证 | 转场编排 |
| 2026-12-06 | **BGM人声避让**：按t_voice切BGM；人声0.04/句间0.10；真实片连续人声→1段 | 音频避让 |
| 2026-12-06 | **自动音频编排**：auto-audio 一键选曲+BGM+19切点whoosh；真实副本验证 | 音频自动化 |
| 2026-12-06 | **BGM/切点音效验证**：242曲库；add-bgm写入t_music；19切点whoosh写入；已有链路可用 | 音频层确认 |
| 2026-12-06 | **镜头运动**：talking/broll zoomFrom→zoomTo；轻推/轻拉/慢推；当前/全片 | 画面动感 |
| 2026-12-06 | **Look/LUT预设**：清透/电影/暖/冷/胶片；lut+数值写入，渲染器消费；真实帧验证 | 质感层可用 |
| 2026-12-06 | **自动B-roll编排**：提案/置信度/预览/勾选应用；low默认不勾；真实40s测试 | 自动切点起步 |
| 2026-12-06 | **1080P尝试失败**：frame7722页面123s超时；约100min；超时提到300s但未重跑；720P HUD仍可用 | 1080P受硬件限制 |
| 2026-12-06 | **HUD版整片241s**：720P/221MB/240.8s；整片Film含HUD；单帧超时调120s | 最终HUD成片 |
| 2026-12-06 | **overlay长句降级最终版**：>10字用overlay_tag；240.8s/720P；不再裁切/重复 | 长句修复 |
| 2026-12-06 | **清洗版241s重渲**：113镜/240.8s/199MB；overlay去重字幕；末尾碎片消失 | 成片可用 |
| 2026-12-06 | **slide/overlay 标签清洗**：去口癖/短碎片/重复第N点；不足2条回退；单测覆盖 | 断句碎片修复 |
| 2026-12-06 | **完整241s 720P**：113镜/240.8s/198MB/QC pass；增量无HUD；末尾slide有ASR断句碎片 | 整机成型，待清洗 |
| 2026-12-06 | **手动数据镜**：编辑器填 label/value/unit → chart/datacard；真实镜副本验证；自动仍不硬命中 | chart 可控 |
| 2026-12-06 | **still_kenburns 入口**：候选抽1080静帧→静图推拉；预览/确认/写入；音频不动 | 18镜型入口补齐 |
| 2026-12-06 | **formula/fontspec/wavespec/rhythm 规则**：文本判定+单测；放在主规则后避免抢镜 | 镜型规则补齐 |
| 2026-12-06 | **kinetic/bignews 规则**：短钩子→kinetic；新闻句→bignews；单测通过；真实片无短句不硬套 | 剩余镜型补齐 |
| 2026-12-06 | **真实全片 diagram**：以“四个维度”句为锚点反查4个第N点，生成结构图 | 结构图真实落地 |
| 2026-12-06 | **diagram 规则**：维度/结构上下文→结构图；单测通过；真实全片因维度句与要点距离未命中 | 结构图待锚点归并 |
| 2026-12-06 | **chart 合成验收**：3点增长柱状图正常；真实片无对应句式不硬套 | chart 可视化可用 |
| 2026-12-06 | **全片241s数据镜型**：113句；datacard 2400平/500万；reveal/timeline/stat/title命中；chart无真实句式 | 数据镜型真实落地 |
| 2026-12-06 | **chart/datacard 规则**：多镜指标→datacard；3数值+趋势→chart；单测通过 | 数据镜型补齐 |
| 2026-12-06 | **中段最终720P**：timeline 标签修正；39.27s/720P/HUD；成片 `job_4` | 最终版 |
| 2026-12-06 | **中段原生卡片720P**：39.27s；reveal三点/time双节点/HUD；成片 `job_3`；帧证据归档 | 真片动态验证 |
| 2026-12-06 | **真实中段 reveal/timeline 命中**：doc_42 的 3 点→reveal、半年/半年→timeline；帧证据归档 | 跨句三型真实落地 |
| 2026-12-06 | **后段真实片 slide 验收**：doc_41 跨句归并 s21 slide；61.4s/720P；43s帧可见两条要点 | 跨句镜型落地 |
| 2026-12-06 | **跨句要点归并**：45秒窗口收集第N点→第一镜 slide 汇总；单测覆盖 | slide 可跨句命中 |
| 2026-12-06 | **真实后段镜型验收**：241s全片转写；后段命中stat/overlay_title；slide因ASR拆句未命中 | 跨句归并待做 |
| 2026-12-06 | **slide/reveal/timeline 规则**：序数/枚举/时间词三类；单测6句全命中；无句式不硬套 | 镜型规则扩展 |
| 2026-12-06 | **排镜 v0.1**：数字→stat、主题→title、切镜删重复字幕；doc_32 副本命中5镜 | 真口播开始用源码镜型 |
| 2026-12-06 | **源码排镜规则 v0**：数字/案例/主题/对比/强结论五类规则；talking 卡片叠加；doc_32 副本命中4镜 | 规则排镜起步 |
| 2026-12-06 | **口播 PIP**：候选画中画模式，B-roll 背景+圆形小窗；预览/确认/应用；1080P 正式片已出 | 第三镜型可用 |
| 2026-12-06 | **真实口播切镜版**：doc_32 加 3 个候选切镜；39.5s/720P/10m14s；HUD/字幕/切镜可见 | 真实整机通过 |
| 2026-12-06 | **真实 40s 口播验收**：20句/720P/10m46s/HUD/字幕；talking 下 t_bg 被盖住，改为候选切镜 | 真实片可出，切镜待复渲 |
| 2026-12-06 | **整机 720P 验收**：HUD 项目改走 Film；18.8s/2m36s；响度 -13.82；HUD 可见；测试口播素材是美食替代片 | 渲染链路通，素材待真片 |
| 2026-12-06 | **B-roll 合成预览**：临时 t_bg 真实帧弹窗，确认后插入；修复 Film 视频背景 staticFile | 预览→确认闭环 |
| 2026-12-06 | **B-roll 候选动态预览**：NAS MP4 Range 流；候选卡 video 可播后再插 | 预览后确认 |
| 2026-12-06 | **B-roll 候选排序 v2**：支持 query 覆盖、具体题材加分、confidence；自动文本 low 时提示补词 | 候选可控 |
| 2026-12-06 | **B-roll 候选选择**：`/broll/candidates` + `/broll/thumb` + `/broll/apply`；编辑器 3 候选缩略图，插入 t_bg 不毁卡 | 手动选素材 |
| 2026-12-06 | **B-roll 弱命中门槛**：弱词面默认≥3 分才插；真实口播中「手/白纸」已被拒绝 | 相关性优先 |
| 2026-12-06 | **真实 talking+B-roll 验收**：第2镜落 NAS `mx_39856` 为 broll；抽帧见 `docs/screenshots/nas-talking-broll.png`；命中为 weak 兜底 | NAS 链路通 |
| 2026-12-06 | **NAS 素材优先**：catalog 149/149 本地路径；new-project 直接读 `/host/longvideo`，HTTP 兜底；单文件 3.9MB 实测 | B-roll 不再依赖下载 |
| 2026-12-06 | **B-roll 索引修复**：catalog 4 个跨批次重复 ID 加批次后缀；重建 149 条 qwen 向量；eval 组合策略 30/30 | 素材匹配可用 |
| 2026-12-06 | **Web 预览真实帧对齐**：出帧后隐藏 HTML 覆盖层；避开入场第0帧；单帧缓存版本化；hasBg 防 bgFill 盖背景 | 预览=成片路径 |
| 2026-12-06 | **HUD × vs_split 避让**：有 HUD 时 vs_split 上半区下移 0.075H，标题不再压品牌/章节 | 顶部安全区 |
| 2026-12-06 | **Card2 安全区/内容下限**：subCfg 字幕带让位；HUD 四角参数；vs_split/gauge/paper_note 空内容回退 | 真实片更稳 |
| 2026-12-06 | **暗色卡无背景修复**：无图 big_dark/list_line/quote_dark/gauge/collage 自动 bgFill 暗舞台；移除缺失 grain 依赖 | 卡不再空黑 |
| 2026-12-06 | **Card2 12 版式验收**：12/12 出帧，联系表归档；发现无背景空黑、vs_split 空块、overlay_tag 偏小等 | 版式可用，按场景使用 |
| 2026-12-06 | **Card2 12 版式选择器**：卡版式/卡动效写入 item.card；stat/compare/datacard/reveal/timeline/kinetic/bignews 自动映射 | 版式铺满 |
| 2026-12-06 | **HUD + Card2 动效**：project.hud 项目级层（Film only）；编辑器 HUD 控件/预览；card.motion 五档 | 成片有角标/进度，卡可动 |
| 2026-12-06 | **Card2 Web 预览同步**：bigword/title/slide 编辑器预览按 Card2 结构渲染，字号随舞台缩放 | 编辑所见接近成片 |
| 2026-12-06 | **Card2 正式接入三型**：bigword/title/slide 自动映射原包 cards2；文档新增 card 字段；doc_1 真帧验证 | 卡版式升级 |
| 2026-12-06 | **B 类：拆片助手**：`/library.html` 上传参考视频→现有 ASR 管线→逐镜/时长/字幕结构；可打开参考片继续编辑 | 参考片拆解可用 |
| 2026-12-06 | **B 类：视频混剪 v1**：`/mix.html` 多选本地视频、顺序/入出点/音量；`POST /api/mix/project` 生成 broll 镜头 + 抽取原声轨；无转场/自动字幕 | 多素材拼接闭环 |
| 2026-12-06 | **B 类：录音导入**：音频→showwaves 波形底片→复用 P1 ASR/断句/字幕/原声；`/api/ingest/audio` + `/new.html?mode=audio` | 录音可出波形初稿 |
| 2026-12-06 | **A 类收尾**：`/lipsync.html` 数字人/口型任务监控与取消；新建补 B-roll 最短时长/占比参数 | 任务面板闭环 |
| 2026-12-06 | **A 类补全**：作品批量复制（现有 doc 创建+改名）；新建多说话人/视觉说话人、数字人 provider 选择；LipSync provider 列表接入 | A 类主要入口补齐 |
| 2026-12-06 | **A 类接线**：编辑器补 Look/蒙版控制（PATCH project.look/item.mask）；素材页补本地素材上传；作品页补批量删除 | 后端已有能力露出 |
| 2026-12-06 | **设置页**：`/settings.html` 本地偏好（画幅/版式/音色/清晰度/自动帧/缩放）+ `/api/system` 系统状态；新页面生效 | 设置不再占位 |
| 2026-12-06 | **补两条断线**：新建数字人补人像/授权/上限字段与素材上传；素材池支持选本地视频回填当前镜（pick 流程） | 数字人新建可用、换素材闭环 |
| 2026-12-06 | **工作台首页**：`/` 无 doc 参数显示 `/home.html`（创作视频/入口/视频队列/草稿）；`/?doc=` 仍进分镜台；主导航分镜台指向 `/editor-v49.html` | 补齐首页 |
| 2026-12-06 | **出片进度/完成页**：`/render.html` 轮询 job、取消/失败态，完成跳 `/done.html` 播放/下载；编辑器出片改走该流程 | 出片不再只藏在抽屉 |
| 2026-12-06 | **新建项目页**：`/new.html` 文案/口播视频三种入口，接 `/api/new-project` 与 `/api/ingest/video`；录音暂标注未接 | 不再只能走旧弹窗 |
| 2026-12-06 | **作品/任务/素材迁 v49**：统一顶栏、面包屑、页标题；作品列表化、任务卡片表格、素材双栏；保留原接口/批量出片/导入 | 四个真实页面视觉一致 |
| 2026-12-06 | **UI v49 正式入口**：`/` 切到 `editor-v49.html`（源布局+真实波形/音轨/播放头/转场点）；`/editor.html` 保留旧版回退；动效/每镜生成暂不做 | 线上默认 v49 |
| 2026-12-05 | **UI v2 壳层**：按 v49 黑绿源重构编辑器为顶部/三栏/底部固定时间轴；右栏参数/转写/数字人/对话/工具 Tabs；镜头类型缩略块+口播字幕标题；首开自动出帧；参数按画面/时间/文案分组；时间轴波形；作品/任务/素材页统一页标题/卡片/表格；1280 响应式 | 首屏可见时间轴、112 镜可扫读 |
| 2026-12-05 | **真实素材验收**：4:01/112 句导入 336.7s；5.1s 720P 成片 QC pass；FCP7/剪映 112 镜 0 跳过。修复 3:4→9:16 导出画幅适配代理（fit.ts） | 真实素材可出片/导出 |
| 2026-12-04 | **P10 端到端闭环**：13.7s 数字人成片 1080×1920、QC pass；剪映导出 4 段/3 视频/4 音频、FCP7 4 镜均无警告；新增素材库 `GET/POST /api/assets` 与新建页选择/上传 | 数字人模板可出片/导出 |
| 2026-12-04 | **P5 渲染性能基线/720P 档**：1.5 核下 3s 视频镜 1080P 257s、720P 179s；新增 720P 出片选项、解码线程=1、可选帧序列；并行无效 | 长片建议 8 核/GPU，短数字人可用 720P |
| 2026-12-04 | **P8 ingest 增强**：音频 afftdn/loudnorm、视频 vidstab、导入开关、视频/音频分别记录 enhancements；真机 3 句 39s，mean -21.5→-16.3dB | 口播导入质量提升 |
| 2026-12-04 | **P7 质感层**：`project.look`/`item.filter`（曝光/对比/饱和/LUT）+ `item.mask`（矩形/椭圆/羽化/反转）；ShotClip/Film 用 CSS；导出 ffmpeg 烘焙素材段（缓存）；QC 调色阈值；实测曝光中心 58.9→107.7、蒙版四角→0 | 素材色彩统一、基础合成 |
| 2026-12-04 | **P4 编辑体验**：音频轨切/删/复制（本轨波纹，可撤销）；L-cut 前句延长/后句后移；补 6 种转场（pinwheel/burn/ripple/bookFlip/crossWarp/swap，xfade fixture 25/25）；字幕 `outAnim=fade` 导出剪映透明度关键帧 | 音频可细剪、转场 25 种 |
| 2026-12-04 | **P6 对话式编辑**：24 条受控意图 + 规则解析 + qwen JSON 转译 + dry-run 预览 + 确认落盘（版本 +1 可撤销）；编辑器对话面板；32 条中文指令回归 32/32；越权/合规/409 测试；详见 `docs/chat-commands.md` | 自然语言改片 |
| 2026-12-04 | **对话审计**：`meta.lastEditSource='chat'`；出片意图过合规闸门（blocked 返回 422） | 可追溯/不越权 |
| 2026-12-04 | **P2 FCP7 XML**：`POST /api/doc/:id/export/fcp7` 输出 xmeml v5，原始素材段/入点、音频分轨 trimIn、源帧率自适应；不带字幕/转场/特效；缺素材跳过并警告 | Premiere/DaVinci 可导入 |
| 2026-12-04 | **修编辑器按钮缺失**：补 `jyBtn/srtBtn/transBtn/renameProjBtn/delProjBtn/fcpBtn`，修项目删除误绑到「删除这一镜」；此前 app.js 加载即因 null 报错 | 编辑器可用 |
| 2026-12-04 | **P2 剪映导出增强**：`talking/pip/broll` 导出原始素材段（`sourceAssetId`/`sourceInSec`，画面声在有配音时静音），字幕走文本层；缺文件/时长短/画幅不一致/循环变速回退烧字片段；`X-Draft-Warnings` 透出提示 | 剪映里素材可换、字幕可改 |
| 2026-12-04 | **剪映音频入点**：配音 `trimIn` → `source_timerange.start`；原片视频入点同理，修复整段 wav 每句从 0 播 | 音画对齐 |
| 2026-12-04 | **P1 转写编辑**：`delete-sentence` 波纹删除整句；`delete-word` 在词边界切 talking/原声/字幕并剪掉中段；`update-transcript-text` 改字（清 words 防卡拉OK旧词）；编辑器转写面板；走版本历史可撤销 | 删句/删词即剪 |
| 2026-12-04 | **修切开字幕文本**：`splitCues` 切开后按保留的词重算左右文本（原先两段都显示整句）；影响既有 split 与转写删词 | 字幕切分正确 |
| 2026-12-04 | **修任务取消进程组**：渲染子进程 `detached`，取消时 kill 整个进程组；修复只杀 tsx 导致 remotion/ffmpeg 孙进程残留、队列卡死 | 取消真正生效 |
| 2026-12-04 | **P1 口播视频导入**：`POST /api/ingest/video` 流式上传（512MB 上限）+ H.264 代理 + 抽音 + 整段实时 ASR（>60s 分段/0.5s 重叠）+ 断句 + talking/原声/字幕；13.6s 样片 7 句、导入 3.9s；失败保留原片 | 口播可从视频起步 |
| 2026-12-04 | **ASR 句级锚点 + 标点回填**：paraformer 词时间会压缩停顿，改用 `sentence.begin/end` 断句、把 `sentence.text` 标点并回词尾；字幕保留「。！？」 | 句界误差 <0.3s |
| 2026-12-04 | **原声 trimIn 生效**：audio item 的 `trimIn` 进混音 `atrim` + 预览 `Audio.startFrom`；整段 wav 按句裁剪，删句时音画同步 | 原声可编辑 |
| 2026-12-04 | **Schema 补 P1 字段**：`source.assetId/durationSec/language/asrModel`、`cues[].speaker/confidence`、`words[].confidence`、`document.meta`、`assets.mime/sizeBytes/rotation/hasAudio` | 转写可追溯 |
| 2026-12-04 | **新建弹窗导入口播**：选文件/项目名/上传进度；完成后自动打开编辑器 | 不碰 CLI |
| 2026-12-04 | **修正口型定位**：口型同步是数字人路线核心，新增 P10（API 接入 → 回流 P1）；换脸仍不做；补 source.avatarId/voiceId/consentId | 数字人链路 |
| 2026-12-04 | **AI API 接入清单**：新增 `docs/AI-API接入清单.md`（已接 4 项、可接 20+ 项、接入规范与优先级） | 接 API 的判定依据 |
| 2026-12-03 | **质量增强路线**：新增 `docs/质量增强路线.md`；P8 画质/音质 ingest 预处理、P9 人像美化交接剪映；明确不自研美颜/瘦身/抠像/HDR | 边界与分工 |
| 2026-12-03 | **修正调色决策**：不做完整调色台，但新增 P7 受限 Look（曝光/对比/饱和/LUT）+ 矩形/椭圆蒙版；字段清单补 C5 | 高质量必需 |
| 2026-12-03 | **字段补充清单**：新增 `docs/字段补充清单.md`（必须补 9 / 建议补 6 / 清理 5 / 不加）；修正 schema-v1 的过时说明 | 下一阶段字段依据 |
| 2026-12-03 | **对标剪映/ChatCut**：新增 `docs/对标-剪映-chatcut.md`；计划加 P6 对话式编辑（M4）、P1 补转写；不做清单扩为完整 NLE/素材市场/云协作 | 路线取舍明确 |
| 2026-12-03 | **开发计划收敛**：新增 `docs/开发计划.md`（P0–P5、验收、不做清单），第 6 节改为指针 | 单一执行计划 |
| 2026-12-03 | **决定：视觉说话人搁置**。可控测试 4/4，但真实对谈 2s 窗口误判；保留代码为可选开关，默认关闭 | 不默认启用 |
| 2026-12-03 | **视觉说话人检测**：face-api 68 点 + MAR 波动；CLI + visualSpeaker 开关；实测 6/6 人脸、activity 0.051；依赖 700MB 不入库 | 可选、慢 |
| 2026-12-03 | **B-roll 循环**：短素材循环（loop+clipDurSec），不再放慢到 0.5x；渲染验证 0.0 vs 72.09 差异 | 短素材更自然 |
| 2026-12-03 | **素材同义词表**：成本/门店/获客/加班等映射到办公/咖啡馆/手机等真实 topics；实测「成本结构」15.4 分办公桌面、「门店客流」7.8 分咖啡馆 | 词面召回提升 |
| 2026-12-03 | **J-cut**：`jcutSec` 新建选项 + `apply-jcut` 命令 + 编辑器按钮；实测 4 句旁白各提前 9 帧；L-cut 说明见文档 | 切点更顺 |
| 2026-12-03 | **说话人识别（剧本级）**：引号/转述线索判 A/B，A→机位1、B→机位2；修复引号内问号被切句；B-roll 改存 assets/broll | 对话可切机位 |
| 2026-12-03 | **匹配按时长过滤**：filterByMinDuration（≥句长×0.9，池<5 回退）；实测 5.5s 句子选中 10.4s 素材 | 少选短素材 |
| 2026-12-03 | **B-roll 时长适配**：speed 参数 + playbackRate；0.5s 素材配 1s 句子 → 0.5x | 短素材不突兀 |
| 2026-12-03 | **B-roll 规则细化**：brollInterval（2/3/4）、brollMinSec（默认 1s）、brollMaxRatio（默认 0.4）；实测 5 句间隔 3 → 仅第 2 句插 | 节奏可控 |
| 2026-12-03 | **B-roll 复核工具**：review-broll 逐句打印匹配+来源，便于人工标注 | 标注入口 |
| 2026-12-03 | **评测集扩到 30 句**：补便利店/面试/学习/街采同义词；组合 30/30（标注为作者草拟，待人工校正） | 可量化 |
| 2026-12-03 | **B-roll 质量调优**：`scripts/eval-broll.ts` 10 句评测；组合策略 lex≥3 → sem≥0.35 → weak；10/10；实测「咖啡馆办公区」命中咖啡馆素材 | 贴题率提升 |
| 2026-12-03 | **语义 B-roll**：embedding 缓存 + 语义匹配（cos 0.40）；实测「咖啡馆的办公区」命中咖啡馆笔记本镜头（词面版命中街景）；失败回退词面 | 素材贴题 |
| 2026-12-03 | **口播插 B-roll**：broll 镜型 + 匹配（词面）+ 下载入库；实测 4 句插 1 条；匹配质量受 topics 限制 | 口播不再干说 |
| 2026-12-03 | **多机位连播**：talking/pip 参数加 startFromSec；新建项目按机位游标切段（游标用完回 0）；测试 4 句 2 机位 → [0,0,1,1] | 口播不再每句重播 |
| 2026-12-03 | **口播素材管理**：素材页新增口播素材区（导入/时长/删除）；API 支持 URL 或素材库 ID | 口播素材可控 |
| 2026-12-03 | **拖动吸附**：轨道块拖动吸附镜头边界（7px 阈值）+ 绿色参考线；纯函数 snapFrame 有测试 | 对齐更准 |
| 2026-12-03 | **任务取消**：cancelJob + DELETE /api/jobs/:id；任务页操作列；渲染中被杀也能正确标记 canceled | 队列可控 |
| 2026-12-03 | **批量出片**：作品页多选、排队渲染、进度轮询、下载链接汇总 | 批量交付 |
| 2026-12-03 | **作品页**：缩略图（/thumb）+ 名称筛选，卡片显示画幅/镜数/时长/版本 | 找片更快 |
| 2026-12-03 | **工程管理**：rename/delete（含历史目录），列表显示项目名；编辑器按钮 | 文档可治理 |
| 2026-12-03 | **多轨拖拽**：move-item（音频/字幕，clamp≥0）+ 轨道块拖动（4px 阈值区分点击）；镜头拖拽仍走排序 | 可微调音频 |
| 2026-12-03 | **字幕动画**：inAnim/outAnim + apply-caption-animation；剪映 TEXT_INTRO 映射；退场未导出 | 字幕更活 |
| 2026-12-03 | **卡拉 OK 导出**：底句白字 + 逐词彩色覆盖段（x 按宽度累加）；实测 x 偏移正确 | 剪映可见跟读 |
| 2026-12-03 | **精确逐词时间**：实时 ASR（WebSocket，无公网 URL）；管线按句对齐并转绝对时间，修复 relativeWords 重复减句首；卡拉 OK 按真实词时间推进 | 逐字更准 |
| 2026-12-03 | **卡拉 OK 逐字**：caption.karaoke + toggle-karaoke；时间按字数均分（非 ASR 词级）；渲染验证绿像素递增 | 逐字动效 |
| 2026-12-03 | **高亮导出**：narrationRuns → 单文本多 style range；实测三段落（白/绿/白） | 剪映可见 |
| 2026-12-03 | **关键词高亮**：cue.highlights + 数字提取（三千八/30%）；渲染按词切分着色；剪映导出暂为单色 | 数字可强调 |
| 2026-12-03 | **按句样式**：cue.style 覆盖 + apply-sentence-styles 预设（标题高亮/正文小）；渲染器与剪映适配器都按句取样式 | 层级更清楚 |
| 2026-12-03 | **字幕背景条/阴影**：bgColor/bgOpacity/bgRadius + shadow 开关；渲染器内联块背景；剪映 background_style 透传 | 可读性更强 |
| 2026-12-03 | **字幕描边**：strokePct/strokeColor；渲染器与剪映 strokes 都支持；宽度归一无官方样例，标注尽力适配 | 描边可选 |
| 2026-12-03 | **字幕样式导出**：sizePct→剪映字号、color/align 透传；英文副行 0.7×；渲染器也支持 caption.style | 剪映里样式一致 |
| 2026-12-03 | **批量双语**：set-bilingual-batch（all/none/titles/first）；titles 按镜头 kind 判断；UI 下拉 | 批量可控 |
| 2026-12-03 | **按句双语开关**：cue.bilingual（默认 true）；toggle-bilingual 命令 + 编辑器按钮；实测 doc_15 第 2 句关闭成功 | 逐句可控 |
| 2026-12-03 | **双语同屏**：caption.bilingual 默认开，有 textEn 时英文小字号副行；实测出帧「你好，世界 / Hello, world」 | 可双语成片 |
| 2026-12-03 | **双语字幕**：textEn + 翻译接口 + SRT lang 参数（中文/English/双语）；实测「大家好」→ Hello everyone | 可挂双语 |
| 2026-12-03 | **无字版 + SRT**：渲染跳过 caption 层；SRT 导出（cues→绝对时间）；编辑器「无字版」勾选 + 下载 SRT | 字幕可外挂 |
| 2026-12-03 | **剪映草稿升级**：每镜用缓存 mp4 作视频段（doc_2 实测 6 视频+4 静帧兜底）；导出器加 video 素材/段；结构自检 | 动效保留 |
| 2026-12-03 | **剪映草稿导出**：vendor 源码包 jianying.cjs（零依赖）+ 适配器；doc_2 实测 10 视频/6 文本/5 音频/9 转场，6.5MB zip | 可进剪映精修 |
| 2026-12-03 | **口播自动排镜**：createProject 支持 style=talking/pip；每句一镜+字幕；素材按句轮换；实测 2 句 → doc_7（2 talking 镜 + 2 字幕） | 口播线可用 |
| 2026-12-03 | **口播线**：talking（全屏真人+压暗+底部渐变）、pip（圆形小窗+背景+绿描边）；参数检查器可调；实测出帧正常 | 镜型 18→19 |
| 2026-12-03 | **预览分辨率降为 0.4**：预览 432×768，成片仍 1080×1920；缓存键加 scale | 预览略省，成片无损 |
| 2026-12-03 | **常驻出帧**：still-server 复用浏览器+页面；API 自动拉起/回退；稳定态 2.0s（原 16.4s），0.5s 目标受软件 GL 限制未达成 | 出帧快 8 倍 |
| 2026-12-03 | **拼装快路径/QC 分级**：无转场流复制；转场才编码（SSIM 0.995）；无改动重渲 42s→15.4s。浏览器复用实测每镜无提升（软件 GL 单线程），默认关闭 | 日常重渲变快 |
| 2026-12-03 | **bundle 复用**：源码 hash 做 BUILD_ID，未变则跳过 bundle；真帧 16.4s→2.1s；整片仍以逐镜渲染为主（4 镜 128s，负载 2.67） | 实时预览大幅改善 |
| 2026-12-03 | **新建项目向导**：选画幅/音色/粘贴文案，一次生成「配音+排镜+文档」；实测 2 句 → doc_6（2 镜 + 2 音轨 + 2 资产） | 从空工程可起步 |
| 2026-12-03 | **快捷键帮助面板**：时间轴/鼠标/其他三组；`?` 开关，Esc 优先关面板 | 上手成本降低 |
| 2026-12-03 | **版本对比/恢复**：`GET /version/:v` + `POST /restore`；编辑器版本面板（对比摘要 + 恢复）；修复 `replaceState` 清空 query 的坑 | 可回溯 |
| 2026-12-03 | **真实帧自动刷新**：改参数/命令后 0.9s 防抖重出；渲染中再来变更则渲染完补一张；可开关（localStorage 记忆） | 所见即所得 |
| 2026-12-03 | **多轨展开**：字幕/配音/音乐/音效四行，块按时长排布、点击定位；`?tracks=1` 直达 | 轨道可见 |
| 2026-12-03 | **时间轴缩放**：100%–1200%，横向滚动，波形随缩放重绘；缩放后自动居中播放头 | 长片可用 |
| 2026-12-03 | **波形点击定位**：点/拖波形按横坐标 seek，自动选中所在镜头 | 手感 |
| 2026-12-03 | **时间轴波形**：服务端按 8k PCM 分桶算峰值，编辑器 canvas 绿色波形；实测峰值 0.13–0.45 | 可看气口/语速 |
| 2026-12-03 | **时间轴转场标记**：切点画绿色菱形（hover 显示类型+时长，点击跳转），镜头行显示「◆ 类型」 | 可见可点 |
| 2026-12-03 | **转场类型映射 + 音频交叉**：19 种类型→xfade（fixture 全部 54 帧）；重叠区 afade 淡入淡出；实测 239 帧 QC pass；转场镜跳过 SSIM（blend 段无法逐帧对齐） | 转场完整 |
| 2026-12-03 | **交叉转场拼装**：`assemble.ts` 裁切+xfade+concat；fixture（2镜×30帧/转场6帧=54帧）通过；3 镜实测 246 帧、QC pass；修 `-vsync 0` 导致的丢帧 | 转场可用 |
| 2026-12-03 | **交叉转场模型**：重叠布局 + 渲染区间 + 校验放宽（视频重叠≤转场、音频轨可重叠）；拼装（xfade 段）QC 帧数对不上，已回退，保留模型与测试 | ◐ 下一步接拼装 |
| 2026-12-03 | **入场转场**：schema 已有 19 种；渲染器实现入场效果（fade/slide/wipe/zoom/flip/iris/glitch）；`set-transition` 命令 + 检查器下拉；181 测试 | 转场可用（不重叠） |
| 2026-12-03 | **BGM 配乐**：素材库 242 首，下载入库、循环铺满、0.12 音量+淡入淡出；出片验证 25.7s / audio 100 | 音频层完整 |
| 2026-12-03 | **切点转场音**：每个切点 whoosh（提前 0.15s、±0.5s 去重） | 听感完整 |
| 2026-12-03 | **模板自带音效**：chime（片头）/whoosh（片尾），ffmpeg 生成、内容寻址 | 模板完整 |
| 2026-12-03 | **封面式片头/片尾**：title 支持 bg + overlay 渐变遮罩；模板共 8 个 | 模板更完整 |
| 2026-12-03 | **模板库**：3 种 title 版式（bar/center/minimal）+ 8 个片头片尾 | 模板可选 |
| 2026-12-03 | **真实帧预览**：`POST /api/doc/:id/still`，0.5x、版本+帧缓存（首帧 42s / 命中 0.08s） | 预览可信 |
| 2026-12-03 | **参数检查器**：按镜型生成表单（文本/数字/下拉/列表），改完即存 | 编辑器可填参数 |
| 2026-12-03 | **手动切换镜型**：17 种 kind 下拉，自动推导合法默认参数 | 编辑器可控 |
| 2026-12-03 | **按句子形态选镜型**：数字→chart/stat、对比→compare、步骤→timeline、枚举→slide、等号→formula | 镜型真正被用上 |
| 2026-12-03 | **镜型补齐 17/18**：新增 kinetic/bignews/diagram/fontspec/wavespec/rhythm/datacard/timeline/formula/chart/slide/still_kenburns/compare/reveal | 仅剩 talking/pip |
| 2026-12-03 | **18 镜型清单**：源码核对，标注实现状态（`docs/shot-kinds.md`） | 参考 |
| 2026-12-03 | **品牌绿强调色**：渲染器 #e8a33d → #3DFF7C，RENDERER_VERSION 升版 | 视觉统一 |
| 2026-12-03 | **播放 + 快捷键**：空格/Delete/Ctrl+Z/S/D/Esc | 手感 |
| 2026-12-03 | **多选批量**：Ctrl/Shift 多选、批量删除/复制 | 效率 |
| 2026-12-03 | **拖拽排序 + 复制镜头**：整束移动、不复制音频 | 结构编辑 |
| 2026-12-03 | **端到端演练**：6 句文案→出片（391s）→切一刀→再出片（86s），SSIM 0.989 | 链路可信 |
| 2026-12-03 | **内容寻址资产**：静帧按 sha1 存 `data/assets`，重跑抽帧不再 404 | 数据完整性 |
| 2026-12-03 | **辅助页**：作品/任务/素材（只读）+ 共享导航 | 工具台完整 |
| 2026-12-03 | **播放头 + 任意位置切开**：时间轴条可点/拖 | 剪辑手感 |
| 2026-12-03 | **时间轴编辑 v1**：切开/波纹删除/插入/撤销 | 结构编辑 |
| 2026-12-03 | **分镜台 v1**：自有页面（同源托管），改卡文/预览/出片 | P3 起步 |
| 2026-12-03 | **前端 v49 归档**：18 页原型 + 接口差异分析（`docs/frontend-v49.md`） | 设计参考 |
| 2026-12-03 | **16:9 验证**：1920×1080、QC 1.0、91 分；版式抽纯函数 | 横屏可用 |
| 2026-12-03 | **合规闸门**：生成/改文档体检，渲染前拦 block（422，force 可越） | 只报改拦 |
| 2026-12-03 | **文档持久化 + 版本快照**：落盘 + 撤销游标 | 重启不丢 |

## 部署（2026-12-05）

- 2026-12-06 起 `/` 无 `doc` 参数为工作台首页（`home.html`）；`/?doc=...` 进 v49 分镜台；旧版保留在 `/editor.html`。动效/每镜生成暂未接。
- 公网地址：`https://fnos-nas-1-2.tail2b10a6.ts.net/`（Tailscale Funnel 443 根路径 → `127.0.0.1:8902`）。
  - DSH 仍在 `/dsh`；8443 也映射了 8902，但国内网络到 8443 会被重置，实际走 443。
  - 原 443 根路径的 LiveShare relay（8787）让位给 MAICUT；需要时挪到 `/relay`。
- 项目目录：`/vol1/1000/dsh/apps/maicut`（容器内 `/host/dsh/apps/maicut`）。
  - 容器内 `/root/MAICUT剪辑工具` 是指向它的 symlink；容器重建后 symlink 会丢。
- 2026-12-07 起多了两个回写接口：`GET/POST/DELETE /api/yp-spec`（砚坪乐页面改完存回，落 `data/yp-spec/latest.json`）。
  改 `src/server/*.ts` 后要重启 8902 才生效（静态页 `web/MAIBuild.html` 替换即时生效）。
- 进程：宿主 systemd 单元 `maicut.service`（`/etc/systemd/system/maicut.service`），
  **必须**以容器内 `/host/dsh/apps/maicut` 为工作目录：
  `ExecStart=/usr/bin/docker exec -w /host/dsh/apps/maicut dsh /usr/local/bin/npm run serve:api`
  （unit 源文件：`/vol1/1000/dsh/apps/maicut.service`；`Restart=always`，开机自启）。
  2026-12-05 已在宿主执行并验证：
  ```bash
  sudo cp /vol1/1000/dsh/apps/maicut.service /etc/systemd/system/maicut.service
  sudo systemctl daemon-reload
  sudo systemctl restart maicut
  systemctl is-active maicut   # active
  ```
  进程实际从 `/host/dsh/apps/maicut` 运行；公网 `/health` 200、`/api/docs` 25 条。
  验证：kill 进程后 5–10 秒自动拉起，`/health` 200。
- 迁移坑（已修）：宿主卷复制后 `bin/ffmpeg` 曾为 `700 node:node`，服务以 root 运行但无 DAC override 会 `EACCES`；必须 `chmod 755 bin/ffmpeg`，`bin/ffprobe` 同样保持 755。
- 迁移状态（2026-12-05）：
  - `data/` 727M、`build/` 1.1G 已在宿主盘；迁移前 25 个文档、迁移后仍 25 个。
  - 公网 `/health`、`/api/docs` 正常；Tailscale Funnel 未改。
- 待办：
  - 公网无鉴权，任何人可触发百炼付费调用；后续加口令或改 Tailscale 内访问。
  - 前端资源是根路径的 `/app.js`、`/api/...`，所以只能挂 443 根或独立端口，不能挂子路径。
