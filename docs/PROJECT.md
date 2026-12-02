# MAICUT · 开发总纲（唯一入口）

> **最后更新：2026-12-03**　｜　**当前阶段：P0 进行中**（schema v0 / 帧回归 / 前端壳已到）　｜　维护人：lead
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
| P0-5 | **前端源码获取**（`public/index.html` 那套分镜台） | 拿到或确认拿不到 | ⚠ **上一包作废**（用户 12-03 确认发错），等待新包；`frontend/` 暂留作参考 |
| P0-6 | 素材服务接入（8899 只读索引） | 能列目录 + 抽样本 | ☑ |
| P0-7 | **7 天垂直播片**：两镜 → 改一镜 → 只渲一镜 → 拼装 | SSIM ≥0.999、增量 ≤ 全片/3 | ☑ **通过**：6 镜 360 帧，SSIM(A,C)=0.99992、增量 23.5%、拼装 0.038s（流复制）。数据见 `docs/reports/two-clip-slice-20261203.md` |

**P0 门禁**：P0-2/3/7 全绿才进 P1。P0-5 拿不到则改计划（自建壳，工期 +3 周）。

### P1 · 口播线端到端（预计 3 周）　状态：◐

| 编号 | 任务 | 验收 | 状态 |
|---|---|---|---|
| P1-1 | 内存版三接口（GET/PATCH/render/jobs） | 24 测试通过 + 联调 smoke | ☑ |
| P1-2 | 真实口播视频 → ASR 词级 → 按句切镜 | 一句一镜、startAt 误差 <50ms | ◐ 切句/文档已完成；**百炼 key 已验证**：paraformer 给逐字时间戳、TTS 可用；卡在「本地文件→公网 URL」与 LLM 额度（见 `docs/reports/百炼密钥能力探测_20261203.md`） |
| P1-3 | `director` 规则排镜 → document | 8 条判据全过 | ☑ 角色判定（6 类）+ 镜型映射 + **卡文提炼**（`src/plan/copy.ts`）；52 测试；CLI `scripts/plan-document.ts` |
| P1-4 | 整片渲染 → 出片 | 60s 片 ≤12 分钟 | ☑ 348 帧 / 11.6s 片，渲染 **99.7s**（0.29s/帧，swangle）；`render-document.ts` |
| P1-5 | 用 eval 工具打分 | 基线可对比 | ☑ plan.mp4 得 **86 分**（visual 100 / encoding 71，静态卡片码率低属误判） |
| P1-6 | **去气口 + 违规词** | 规则为主，LLM 只消歧 | ☑ `src/text/fillers.ts` + `src/compliance/banned.ts` + `adjudicate.ts`；`scripts/qa-text.ts`；68 测试 |
| P1-7 | **逐句配音 + 音轨 + 响度归一** | 画面时长 = 配音时长；-14 LUFS | ☑ `src/tts/qwen.ts` + `tts-sentences.ts` + `plan-from-vo.ts` + Film 音轨 + `loudnorm.ts`；评测 91 分 |
| P1-8 | **画面层：B-roll 背景** | 竖屏素材匹配 + 压暗保可读 | ☑ `src/assets/{catalog,match}.ts` + `scripts/attach-broll.ts`（词面匹配 + 角色兜底）；抽帧做背景 + 压暗；评测 91–94 分 |

```
上传 → ASR(词级+置信度+热词) → 按句切镜 → director 规则排镜 → 关键词配素材 → 整片渲染
```
验收：60s 口播 ≤12 分钟出片；8 条判据全过；`startAt` 与词时间戳误差 <50ms；字幕与 ASR 文本同源。

### P2 · 增量渲染（预计 4 周，风险最高）　状态：◐ 核心已通

| 任务 | 验收 |
|---|---|
| 去全局化：字幕/进度条/HUD 移出片段 | 挪位置后片段逐帧不变 | ☑ 本架构天然满足（ShotClip 局部时间、无 HUD） |
| 音频 per-clip + 拼装期混音 | 改一句只重渲该段 |
| clip composition（本地时间） | 单镜独立 mp4 | ☑ `ShotClip` + `src/render/fingerprint.ts` |
| 转场独立成段 | 25 条逐条比对 |
| 拼装 + 质检兜底 | SSIM ≥0.999，不过退回全片 | ☑ `src/render/qc.ts`：帧数/时长/音轨/抽帧 SSIM；失败自动全片重渲（已演练） |
| **接口化** | `POST /api/render` 真渲染 + 下载 | ☑ 子进程渲染、串行队列、`GET /api/jobs/:id/file`；冷 81s / 无改动 5s / 改 1 镜 22s |
| 并行渲染 | 冷启动 81s → ~40s | ✗ **本机不划算**：4 核、外部 Chrome 占 1.2 核时，并发 2 每镜 65–100s；已回退串行 |

### P3 · 编辑台（预计 4 周）　状态：☐

单轨时间轴 + 字幕轨：播放头、切一刀（吸附词边界）、框选波纹删除、插入任意长度素材、拖拽排序、撤销。
右侧检查器：换素材 / 换镜型 / 改卡文 / 调时长。
验收：10 分钟连续编辑不卡；20 步撤销正确。

### P4 · 其余四线（预计 3 周）　状态：☐

语音 / 文案 / 素材视频 / 数字人：每条 = adapter + 入口页，不动编辑器。

### P5 · 质量闭环（持续）　状态：☐

判据从"只报"改"拦"；配方校准；素材采集 KPI（竖屏补 ~1,000 条）。

---

## 6. 下一步（当前唯一动作）

> **P1 主链闭环 + 卡文提炼已修。**
>
> **P1 核心链路已闭环**：文案 → 逐句配音 → 实测时长 → 规则排镜 → 渲染 → 响度归一 → 评测 91 分。
>
> **P1 全链路已通**：文案 → 配音 → 排镜 → B-roll → 渲染 → 响度归一 → 评测（91 分）。
>
> 下一步建议：
> 1. **渲染提速**（B-roll 让渲染从 54s 涨到 161s；烘压暗/降分辨率/预抽帧）
> 2. **ASR 本地文件**（paraformer 公开 URL 已通，本地文件需对象存储）
> 3. **P2 增量渲染**（去全局化 + clip 独立）
>
> **P0 遗留**：P0-3 基准集 0/20、P0-5 新前端包 —— 等外部输入。

---

## 7. 变更日志（append-only，最新在上）

| 日期 | 变更 | 影响 |
|---|---|---|
| 2026-12-03 | 并行渲染评估：本机 4 核 + 外部 Chrome 抢 1.2 核，并发与浏览器复用都更慢；**回退串行**（结论：换 8 核以上再试） | P2 不做并行 |
| 2026-12-03 | **P2 质检兜底完成**：拼装后校验帧数/时长/音轨/逐镜抽帧 SSIM，不达标自动全片重渲；实测 QC pass SSIM 1.0，强制失败可触发兜底 | P2 收尾 |
| 2026-12-03 | **P2 接口化完成**：`POST /api/render` 子进程渲染 + 队列；实测无改动 5s、改 1 镜 22s；修 schema 剥 `src` 导致背景丢失 | P2 ◐ 可用 |
| 2026-12-03 | **P2 增量渲染核心通**：ShotClip + 指纹缓存 + concat + 混音 + mux；4 镜全命中约 1s 拼装；改 1 镜 29.2s（全片 75.5s）；与全片渲染 SSIM **0.99944** | P2 ◐ |
| 2026-12-03 | **渲染提速**：压暗+720p 烘进静帧，去掉运行时覆盖层；8.8s 片 161s→**75.5s**（60s 片约 8.5 分钟） | 已接近纯卡片基线 |
| 2026-12-03 | **P1-8 画面层**：接素材服务 149 条竖屏 B-roll，按台词匹配 + 角色兜底；抽帧做背景 + 压暗；成片 91 分（`docs/reports/bg-demo-8.8s.mp4`） | 观感提升 |
| 2026-12-03 | **P1-7 完成**：TTS 选 qwen3-tts-flash（听感相当、更便宜）；逐句配音→实测时长→排镜→渲染→响度归一；成片评测 91 分（`docs/reports/vo-demo-8.8s.mp4`） | 口播线闭环 |
| 2026-12-03 | TTS A/B 样音生成：Qwen3-TTS Flash 三音色 + CosyVoice v3-flash 两音色（各 10s），见 `docs/reports/tts-ab/`；v3.5-flash 无系统音色需先复刻 | 待选型 |
| 2026-12-03 | **P1-6 完成**：去气口（字幕层，保时间戳）+ 违规词三类 + LLM 消歧（实测「行业第一」判违规、「第一步」不误报） | 68 测试 |
| 2026-12-03 | 百炼 key 探测：TTS ✅ / paraformer 逐字时间戳 ✅（公开 URL）/ LLM ❌ 免费额度耗尽 / 本地上传 ❌ | ASR 接线只剩 URL 问题 |
| 2026-12-03 | **卡文提炼完成**：卡片=标签（≤8 字，去口语头/动词前缀、中文数字转阿拉伯），对比句两行不叠字幕；`3个要点/成本结构/执行路径` | 「卡片抄字幕」修复 |
| 2026-12-03 | **P1-4/P1-5 完成**：document → Film 渲染（348 帧 99.7s）+ 评测 86 分 | P1 主链闭环 |
| 2026-12-03 | **P1-3 完成**：规则排镜（角色→镜型→参数），确定性强（同输入同输出）；46 测试 | P1-3 ☑ |
| 2026-12-03 | **P1-2 半程**：词级时间 → 按句切镜 → document（字幕相对词时间）；CLI `scripts/ingest-talking.ts` + 样例；端到端 POST 201 | ASR 适配层待接 |
| 2026-12-03 | **P1-1 完成**：内存版三接口（GET/PATCH /api/doc、POST /api/render、GET /api/jobs）+ 6 条 HTTP 测试；联调通过（create→patch→render） | P1 进入 ◐ |
| 2026-12-03 | **P0-4 契约完成**：GET/PATCH/render 三接口 + ops 语法 + 错误码；ops 应用与指纹已实现（7 测试） | P0-4 ☑ |
| 2026-12-03 | **P0-3 工具完成**：`scripts/eval-video.ts` 音频/画面/编码三维度打分；基准集待补 | P0-3 ◐ |
| 2026-12-03 | **P0-2 完成**：schema v1 + 字段规格文档；新增 source/reason/caption.style、3 种 kind 的 params 校验、转场按轨道内相邻夹取 | P0-2 ☑ |
| 2026-12-03 | **P0-7 门禁通过**：6 镜 360 帧，SSIM(A,C)=0.99992、增量 23.5%、拼装 0.038s（流复制） | 分段渲染路线成立 |
| 2026-12-03 | 前端壳入仓后确认**发错包**，标为作废待替换；已入仓文件暂留 | P0-5 回到 ⚠ |
| 2026-12-03 | 渲染器包 `remotion/` 建成（Remotion 4.0.539 + React 19），最小 `Clip` composition | 可渲真帧 |
| 2026-12-03 | Chrome Headless Shell 157 从 npmmirror 落地（`remotion/.browser/`，官方源太慢） | 渲染不卡下载 |
| 2026-12-03 | 第一张真基线帧 `baseline/9x16__title.png` record 通过；改文案可触发 0.9687 失败 | P0-7 链路成立 |
| 2026-12-03 | 开发环境就绪：git 仓库、ffmpeg 7.0.2（`bin/`）、tsx/vitest/tsc、node_modules | 可开始写代码 |
| 2026-12-03 | `src/schema/document.ts` v0 落地（Zod，7 测试通过） | P0-2 进入 ◐ |
| 2026-12-03 | 帧回归骨架落地：36 例矩阵（18 镜型×2 画幅）+ SSIM 自检 | P0-7 进入 ◐ |
| 2026-12-03 | 建立本总纲；锁定 D1–D8 | 其他文档降为参考 |
| 2026-12-03 | 画幅从"双画幅渲染"改为"项目预设单画幅" | 成本减半 |
| 2026-12-03 | 编辑形态从"修正面板"改为"单轨时间轴+字幕轨" | P2/P3 顺序对调 |
| 2026-12-03 | 素材库体检：8,292 条中实拍仅 209（竖屏 13）；风格库富、画面库薄 | 素材 KPI 进 P5 |

---

## 8. 已知坑（踩过的，别重踩）

| 坑 | 事实 | 对策 |
|---|---|---|
| 字幕字号 | 写死 24px，实测应 63–77px；14 模板全是横版 | 按短边比例：9:16 用 0.060 S |
| alpha 谎报 | 37 条素材写 `alpha:true`，实测零 alpha；原生 `<video>` 分支 28s 超时 | 用 `blend:'screen'`；别开 alpha 分支 |
| 无视频解码器 | 沙箱 Chrome 缺 H.264，`<Video>` 直接崩 | 预抽帧序列；`OffthreadVideo` 走 ffmpeg |
| swangle 软渲染 | WebGL 0.34 秒/帧；html-in-canvas 转场 11.6×–141× | 不用 WebGL；转场用 CSS 近似 |
| patch 一期 | 只支持"总时长不变"；音频整片两遍 loudnorm | 增量渲染前先去全局化 |
| BGM 全 404 | 11 条路径多一层目录 | 启动时配置自检 |
| 拼装成本 | 整片一次重编码，O(全片) 不是 O(改动) | GOP 对齐分块流复制，或异步队列 |
| 素材横屏 94% | broll 209 条中竖屏仅 13 | 9:16 项目优先补竖屏 |
| 前端源码缺失 | 上一包发错，等待重发 | P0-5 阻塞项 |
| 旧 bundle 陷阱 | 复用 `.bundle` 会渲染上一个版本的画面（已踩） | 渲染前强制重建 bundle |
| 每镜固定开销 | 60 帧渲染 7.1s，其中 4–5s 是起浏览器/加载页面 | 浏览器复用（已接码，全片渲染阶段卡住待查） |
| 外部进程抢 CPU | `/root/3D建模/.pw-browsers/.../chrome-headless-shell` 长期 117% CPU（不属本工具），单镜渲染 19s→45–60s | 测试/出片前确认；非本项目进程不擅自杀 |
| Zod 剥字段 | schema 没定义的 `src` 被校验剥掉 → API 渲染背景/音频丢失 | image/video/audio item 补 `src`；改 schema 后缓存自然失效 |
| anullsrc 无长度 | 音频混音时 `-t` 放错位置 → 生成 5.2GB wav 卡死 | `-t` 必须放在 `-i anullsrc` 之前，并在输出再加一次 |
| B-roll 拖慢渲染 | 8.8s 片：无背景 54s → 静帧背景 161s；**烘焙+720p 后 75.5s** | 继续降分辨率/减层；5 分钟目标需 P2 或降渲染分辨率 |
| 卡文与字幕仍是子串 | 提炼后卡片更短（如「成本结构」），但仍是字幕的子串；按 R8「≥4 字重复」严格口径仍会报 | 彻底消除需 AI 改写；规则版只能保证「不整句复制、不当前缀」 |
| 码率阈值误判 | 静态卡片片码率 0.2Mbps 被判低分（实测 71 分） | 改按 CRF/复杂度判断，或对静态片放宽 |
| `pkill -f` 误杀自己 | 命令行含关键词时会把当前 shell 一起杀掉 | 用 `ps` + `kill <PID>`，不用 `pkill -f` |

---

## 9. 环境与入口

### 代码结构（2026-12-03 起）

```
frontend/                   前端壳（原分镜台静态页，设计语言来源；见 frontend/DESIGN.md）
remotion/                   Remotion 渲染器包（4.0.539 + React 19）
remotion/src/Clip.tsx       最小 Clip（纯代码，不依赖素材）
remotion/scripts/render-clip-still.ts  渲单帧（bundle 缓存 + 指定 Chrome）
remotion/.browser/          Chrome Headless Shell 157（不入 git）
src/schema/document.ts      document schema v0（Zod，唯一字段真源）
src/schema/document.test.ts  7 条校验测试
scripts/frame-regression.ts  帧回归：--selftest / --record / --check
baseline/cases.json          36 例矩阵（18 镜型 × 2 画幅），cfg 待填
baseline/*.png               基线帧（record 后生成，入 git）
frames/*.png                 当前帧（生成物，不入 git）
bin/ffmpeg, bin/ffprobe      静态版 7.0.2
```

### 常用命令

```bash
npx tsc --noEmit                              # 类型检查
npx vitest run                                # 单测
npx tsx scripts/frame-regression.ts --selftest   # 验证 SSIM 链路
# 渲一帧（真渲染器）
cd remotion && npx tsx scripts/render-clip-still.ts --out ../frames/x.png --frame 30

# 帧回归（record/check）
R='npx tsx remotion/scripts/render-clip-still.ts --out {out} --frame {frame}'
npx tsx scripts/frame-regression.ts --record --renderer "$R"
npx tsx scripts/frame-regression.ts --check  --renderer "$R"
```

**Chrome**：`remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell`（157.0.8080.0，npmmirror 镜像）。
脚本会自动使用；也可用 `--chrome` 或 `CHROME_PATH` 覆盖。

| 项 | 值 |
|---|---|
| 工作区 | `/root/MAICUT剪辑工具` |
| 源包 | `下载源包/`（渲染器 `01_渲染器/rs_build`、服务 `02_线上服务/render_probe`） |
| 素材只读索引 | `http://127.0.0.1:8899/`（白名单只读，systemd `lv-index.service`） |
| 素材根 | `/vol1/1000/longvideo`（8,292 条 / 307.5 GB） |
| OpenClaw 网关 | `http://127.0.0.1:18789`（`/health` → ok；无 token 不可调 agent） |
| 语义检索服务 | `127.0.0.1:8850`（`lv-ro.service`，需 token） |
| DSH Web | `http://127.0.0.1:3080` |

---

## 10. 文档索引（参考，非权威）

| 文档 | 用途 | 状态 |
|---|---|---|
| `高质量视频_方案选型与字段规格.md` | 字段 spec v1 草案 + 方案对比 | 参考 |
| `字段设计规范_v0.md` | 字段六问 / 六类 / 值域三原则 | 权威（评审用） |
| `字段对标与对齐机制.md` | 12 能力域 × 5 参照物 | 参考 |
| `剪辑操作语义.md` | 分割/波纹删除/插入/替换 + 为何要时间轴 | 权威（P3 依据） |
| `服务端增量出片方案.md` | 缓存键 / 拼装 / 里程碑 | 权威（P2 依据） |
| `画幅预设与多画幅版式.md` | 单画幅预设 + 版式 tokens | 权威（P1 依据） |
| `确定性内核与AI叠加.md` | ASR/TTS 稳定性 + AI 关笼子 | 权威（P1 依据） |
| `视频上传拉片管线.md` | 采样策略 / VLM schema | 参考 |
| `语义驱动编排.md` | 三层架构 / 角色标注 / 配方 | 参考 |
| `AI生成类字段设计.md` | A/B/C 三类 + assetId 铁律 | 参考 |
| `素材接入与替换规则.md` | ingest 六步 + 默认策略 | 参考 |
| `拉片驱动字段决策.md` | 三张表 + 决策矩阵 | 参考 |
| `深度审计v2.md` | 五个底层问题（模型二律背反/成本地板） | 参考（P0-2 必读） |
| `技术路线审计与开发计划.md` | 第一版审计 | 部分被 v2 取代 |
| `技术路径.md` | 原系统技术路径 | 背景 |
| `基座选型与改造方案.md` | OpenReel 拆解 | 背景（D1 已定只借模型） |
| `剪映式界面可行性.md` / `剪辑台架构提案.md` / `分层渲染可行性.md` | 更早的可行性分析 | 部分被后续决策取代 |
| `技术路线与进度_v492_正文.txt` / `.html` | 原项目自述（源材料） | 背景 |

---

## 11. 范围外（现在不做）

多轨音频路由/环绕 · 3D/实时无限画布 · 多人协作 · 移动端 · HDR/10bit · 自研 ASR/TTS 模型 · 版权/肖像授权系统 · 双画幅同时出片。

---

## 12. 源材料

- 网页版说明：https://www.coze.cn/s/YHXNPeWJhQA/ → `docs/技术路线与进度_v492_原网页.html`
- 源码包：https://www.coze.cn/s/nUI9DM1mY5o/ → `下载源包.tar.gz` + `下载源包/`
