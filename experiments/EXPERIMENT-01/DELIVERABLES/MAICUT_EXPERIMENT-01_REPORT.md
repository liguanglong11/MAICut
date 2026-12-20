# MAICUT EXPERIMENT-01 — 《雨林之上》Rainforest SUP

- 日期：2026-12-20（Asia/Shanghai）
> 文中相对路径均相对 `experiments/EXPERIMENT-01/`。
- 类型：开放式 AI 视频生产能力探索实验；概念宣传片，不是真实商户广告，不代表 MAICut 产品功能。
- 结论：**确实完成并交付 30.000 秒、1080×1920、30fps 的 H.264 + AAC 可播放 MP4。**

## L1 — 实验结论

### 成片

**`MAICUT_EXPERIMENT-01_RAINFOREST_SUP_30s_1080x1920.mp4`**

- 时长 30.000s（900 帧）；1080×1920（9:16）；30fps；H.264 High / yuv420p；AAC 48kHz stereo / 192kbps
- 文件：38,646,012 bytes；SHA-256 `3b6f709132d75fac1429374f30f020d52ae1210adebfddb9d841f32ef8c94e79`
- 成片在 `DELIVERABLES/`；QA 结果见 `production/qa/qa_summary.json`
- 实测响度 −13.72 LUFS、true peak −0.80 dBTP、LRA 2.70 LU（目标 −14 / −1）
- 解码错误 0；900 帧完整；blackdetect 仅命中预期转场/片尾的 0.1s 黑场（26.17s、29.87s）

### 内容

8 个镜头的 30 秒结构：`雨林河道航拍问题钩子 → 热带雨林瀑布 → 俯拍 SUP 划行 → 翡翠河道 → 站上 SUP 的人物 → 热带水上屋/皮划艇 → 伊瓜苏瀑布 → 片名与 CTA`。
主题文案：**「你试过 在雨林里划 SUP 吗？」→「把城市，留在岸上。」→「站起来，世界就慢了。」→「这个夏天，去雨林划 SUP。」**
片尾标题：**雨林之上 / RAINFOREST SUP / 去雨林，划进夏天。**

### 质量自评

以短视频平台概念广告片的标准，我认为达到**中上、可发布的概念样片水平**：有明确的钩子、转场节奏、统一字号体系与中英打字层次、调色、音乐响度标准化；两轮 QA 后修正了片尾标题重叠和 SUP 人物裁切过松的问题。

**最大的能力限制 / 诚实边界**：

1. 画面是 Pexels 免费授权素材的创意混剪，**不是同一个真实雨林目的地的一次实拍**；其中河道航拍是温带山地森林、SUP 人物是马尔代夫海域、瀑布包含伊瓜苏。作为概念片成立，不能当作某地旅游产品的实景证明。
2. 当前环境没有可用的 Google Gemini API key，`generate_image` 调用失败；没有生成任何 AI 图像/视频。没有购买 Envato 等付费素材。
3. Wikimedia/Pixabay 在本机不可用（429/超时或 Cloudflare），未能拿到更贴合“雨林 SUP”的单一素材。
4. 没有使用人声配音：macOS TTS 可用，但只生成了 2.49s 测试音，不在成片中。
5. 模型无法直接“听”音乐，只能依据曲目元数据（欢快/电影感/Jungle Expedition）和能量曲线/onset 分析作选择。

### 对 MAICut 的价值

本次已经形成了一个**可复用的实验级制作闭环证据**：本地素材盘点 → free-stock 检索 → 多帧 contact sheet → 8-shot 时间线 → Pillow 字幕层 → FFmpeg crop/eq/zoompan/xfade → loudnorm → ffprobe/blackdetect/逐帧 QA。
它证明了 MAICut 的素材库、音乐库、540p 真渲染链路之外，还可以用一个小型“shot-level 编辑脚本 + QA”把零散素材组织成可传播的概念片。**这只是一次成功案例，不是成熟产品工作流；没有改动 MAICut 业务代码/main/Workbench。**

## L2 — 执行与工作流

### A. 实际工具清单（实际执行过）

| 工具 | 版本/来源 | 实际任务 | 使用方式 | 费用/限制 |
|---|---|---|---|---|
| FFmpeg | 9.1.git-https://www.martin-riedl.de（`/Users/wang/.local/bin/ffmpeg`） | 解码、裁切、zoompan、xfade、字幕叠加、H.264 编码、AAC、loudnorm | CLI，Python subprocess 调起 | 免费；编码耗时约 42s |
| FFprobe | 同 FFmpeg 构建 | 候选/成片规格、时长、帧数核验 | CLI | 免费 |
| Python | 3.12；bundled DSH runtime | 编排、数值分析、生成字幕 PNG、写时间线和 manifest | 脚本 | 免费 |
| Pillow | 12.3.0 | 1080×1920 RGBA 字幕层、渐变 scrim、阴影、片尾 | Python import | 免费 |
| numpy | 2.3.5 | 音乐能量/RMS/onset-BPM 分析、QA 音频 RMS | Python import | 免费 |
| Pexels | pexels.com（CDN + download 重定向；浏览页被 Cloudflare 403） | 4 条已用视频、4 张已用照片；8 条候选视频、8 张候选照片文件（含 1 份重复，7 张不同） | HTTP `curl -L` 直接下载；`web_search` 找页面 ID | Pexels License：免费使用，可修改，无强制署名；未购买/未注册 API key |
| Coverr 本地音乐库 | `materials/music/gO5OUj9XwF.mp3`，曲名 *Jungle Expedition*（本地 `build/music.json`：欢快/电影感，141.872s） | 全部 30s 背景音乐 | 本地 MP3 → FFmpeg `atrim/afade/loudnorm` | Coverr License：免费商用/可修改，署名非强制；来源为既有 MAICut 素材包 |
| DSH `web_search` | DSH 当前会话 | 素材发现/许可确认（Wikimedia、Pexels、Coverr License） | 模型工具 | 免费；返回源站点文本 |
| shell / DSH 文件工具 | bash、read、write、read_image、todo/timeline | 盘点、下载、写文件、查看缩略图、计划跟踪 | 工具调用 | 本地 |

**真正执行过但失败的调用（未产生内容）**：

- `generate_image` 1 次：报 *requires the Google Gemini API key*；未生成任何图像。**未**使用 `edit_image`。
- Wikimedia Commons API：成功返回候选（例如 Amazon River public-domain 竖屏视频、SUP Munich CC BY-SA）但在后续请求返回 HTTP 429，`upload.wikimedia.org` 下载超时/SSL 失败；**未用其任何素材**。
- `say -v Tingting`：生成 1 条 2.49s 的试音；**未放进成片**。
- Node 20.19.5 仅用于环境版本确认，**未在制作链路中使用**。
- MAICut 本地 `data/assets` 视频（26 条）和 `build/catalog.json`：用 contact sheet 实际看过——办公室/人物/口播/室内，**没有雨林 SUP 素材，未使用**。
- `materials` 音乐库的另外两首（rainforest / Tropicalia）：仅做波形/能量比较，**未使用**。
- `data/assets/sfx`（0.6s 音效）：仅查看，**未使用**。
- 考虑过但没有使用的素材源：Envato（付费 → 不买）、Pixabay（Cloudflare 阻挡）、Unsplash 页面（导流到反机器人页面；未取得可下载图片）。
- 8 条视频候选中只有 4 条进成片：`river_forest_29158867`、`paddle_lake_33916655`、`tropical_kayaks_38629994`、`misty_forest_29792616`。另外 4 条（forest_river_32013581、paddle_aerial_36862413、tropical_river_29920645、forest_waterfall_8050125）看了 contact sheet 后弃用。

**许可/来源**：逐项作者、ID、license 与来源页在 `source_candidates/source_manifest.csv`；Pexels License：https://www.pexels.com/license/ ；Coverr License：https://coverr.co/license/ 。没有使用未经授权的商业素材。

### B. 实际工作流（按发生顺序）

1. **理解需求**：不是普通开发任务，目标是 30s 9:16 热带雨林 SUP 体验宣传片；先交付成片，再反向提取工作流；不改产品代码、不买服务。
2. **本地盘点**：列 `data/assets`、`remotion/public`、`materials` 目录与扩展名；用 FFprobe 看 26 条本地视频规格；用 Pillow contact sheet 看图后判断本地没有雨林/SUP 素材。读 `build/music.json` 发现 `rainforest`、`Jungle Expedition` 等 242 首本地音乐。
3. **素材调查**：`web_search` 搜 Wikimedia/Pexels/Pixabay/Envato；尝试 Wikimedia API 和直接下载（遇到 429/SSL 超时），尝试 Pixabay（Cloudflare）；确认 Pexels 图片/视频 CDN 可达。用 `curl -L https://www.pexels.com/download/video/<id>/` 重定向到 `videos.pexels.com` 的原始 mp4；下载候选图；用 `images.pexels.com/photos/<id>/pexels-photo-<id>.jpeg?auto=compress&cs=tinysrgb&w=1600` 下载候选图片。
4. **镜头筛选**：每条候选视频取 4 个时间点、对 SUP 两条做 1.5–2s 时间序列 contact sheet。实际看到内容后才选定：最像雨林水面的两段俯拍 SUP、森林河道航拍、雾林、瀑布、热带水屋/皮划艇。逐张做 9:16 crop test，确认主体仍在画面里。
5. **内容结构**：选择“提问钩子 → 离开城市 → 进入绿色 → 听水 → 站立慢下来 → 夏天冒险 → CTA → 片名”。8 镜头总长 30.0s；字幕用大字重黑体 + 中文衬线做片名、绿色/lime 英文小标签，设顶部索引 01–08 与安全区留白。
6. **字幕层**：Pillow 生成 1080×1920 透明 PNG——底部黑色渐变 scrim（给字留对比）、顶部轻 scrim、颗粒式排版、暗色投影；每镜 1 张 `overlay_01..08.png`；通过 FFmpeg overlay 带 alpha fade-in/out（约 0.3s）。
7. **镜头与时间线**：每个 shot 单独标准化成 1080×1920/30fps：视频用 `scale+crop+eq`；静帧用 `zoompan` 做 1.0→1.04–1.08 慢推；镜头长度 3.6/3.9/5.1/3.9/3.9/3.9/3.9/3.9s。然后以 7 个 0.3s `xfade`（最后边界 fadeblack）按边界 `0,3.6,7.2,12.0,15.6,19.2,22.8,26.4,30.0` 串成 30.0s。完整时间线/字幕文案：`production/timeline.json`、`production/MAICUT_EXPERIMENT-01_RAINFOREST_SUP.srt`。
8. **音乐与声音**：本地 `materials/music/gO5OUj9XwF.mp3`（Jungle Expedition）取 0–30s；`afade in 0.65s`、`afade out 2.5s at 27.5s`、`loudnorm I=-14:TP=-1:LRA=7` → AAC 48k stereo 192k。没有人工旁白/配音；`say` 测试音未用。
9. **渲染**：先逐条 shot 用 libx264 `preset fast crf16`，然后 master 用 `preset slow crf17`、`-pix_fmt yuv420p`、High@4.2、`-movflags +faststart`。最终 30.000s / 900帧 / 38.65MB。最终一轮干净重渲 70.8s（shots 29.05s + master 41.75s）。
10. **QA 与重做**：ffprobe 规格；全量 decode 0 error；blackdetect；loudnorm 读数；每 1s 音频 RMS 检查首尾 fade；24 帧 contact sheet + 1.8/16.4/27.5s 全尺寸帧。发现并修复：① 片尾大标题与 RAINFOREST SUP 重叠 17px → 副标/规则线下移；② SUP 人物照片上方天空太多 → 改紧裁 `810×1440:400,850` 并重新全流程渲染。再跑一轮 QA。**没有**修改产品代码。
11. **证据**：所有命令与耗时在 `production/build_video.log`；所有中间 shot、字幕 PNG、QA 帧、contact sheet、hash 与快照都在 `production/`。本报告的 L3 给出关键哈希。仍在 `experiments/EXPERIMENT-01`，未改动 `main` 或 MAICut 业务状态。

### C. 可复用的执行细节

**分镜/时间线（30fps）**

| # | 时间(s) | 来源（文件） | 时长 | 主文案 | 处理 |
|---:|---|---|---:|---|---|
| 1 | 0.0–3.6 | `river_forest_29158867.mp4` | 3.6 | 你试过 / 在雨林里划 SUP 吗？ | 原速航拍；eq；原片 60fps→30fps |
| 2 | 3.6–7.2 | `jungle_waterfall_36129931.jpg` | 3.9 | 把城市，留在岸上。 | 9:16 crop 675×1200→1080×1920; zoom 1→1.08 |
| 3 | 7.2–12.0 | `paddle_lake_33916655.mp4` | 5.1 | 划进一片 / 会呼吸的绿 | 4K 16:9→ crop 810×1440→9:16; eq gamma1.10 |
| 4 | 12.0–15.6 | `lush_river_34997040.jpg` | 3.9 | 沿着水声 / 往深处去 | crop 675×1200; zoom 1→1.07 |
| 5 | 15.6–19.2 | `paddleboard_maldives_29359988.jpg` | 3.9 | 站起来 / 世界就慢了 | 紧裁 810×1440 x400,y850→9:16; zoom 1→1.035 |
| 6 | 19.2–22.8 | `tropical_kayaks_38629994.mp4` | 3.9 | 把夏天 / 过成一场探险 | 4K crop中心 9:16; eq |
| 7 | 22.8–26.4 | `iguazu_falls_30785013.jpg` | 3.9 | 这个夏天 / 去雨林划 SUP | crop 596×1060（x~552）; zoom 1→1.06 |
| 8 | 26.4–30.0 | `misty_forest_29792616.mp4` | 3.9 | 雨林之上 / RAINFOREST SUP / 去雨林，划进夏天。 | 原 1080×1920 60fps→30; darker grade; 片名 |

- 转场：`xfade=transition=fade:duration=0.3:offset=...`，offsets `3.3, 6.9, 11.7, 15.3, 18.9, 22.5, 26.1`；末转场 `fadeblack`；全局 fade in 0.45s / fade out 0.5s at 29.45s。
- 全片 `vignette=PI/5`；片尾 title card 在 misty forest 上带深色 scrim。
- 关键 FFmpeg 静帧慢推参数：`zoompan=z='1+0.08*on/117':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=117:s=1080x1920:fps=30`（不同 shot 改 0.035–0.08）。
- 字幕字体：主文案 `SourceHanSansSC-Heavy.otf`，片名 `SourceHanSerifSC-Bold.otf`，英文小标 `/System/Library/Fonts/SFNS.ttf`；主文案 x=70、顶标 y=86/142、主块 y≈1015、英文副标跟随并在主文后 44px。
- 逐条 shot 命令和 filters：`production/build_video.py`；overlay 生成：`production/build_overlays.py`；日志：`production/build_video.log`。
- 数据传递：`source_candidates/` → `production/shots/shot_01..08.mp4` (1080×1920, 30fps, 无音) → xfade master + `materials/music/gO5OUj9XwF.mp3` → `production/final/`。中间状态在本机，不依赖任何 SaaS 内部执行细节（Pexels/Coverr 是原生素材/音乐文件，无黑箱生成过程）。
- 素材下载 URL 规则：Pexels `https://www.pexels.com/download/video/<id>/` 302 到 `https://videos.pexels.com/video-files/...mp4`；图片 `https://images.pexels.com/photos/<id>/pexels-photo-<id>.jpeg`。下载的 8 条视频/8 张候选照片文件约 1.0GB。
- 最终校验：`ffprobe`、`ffmpeg -f null -` (decode)、`blackdetect=d=0.1:pix_th=0.10`、`loudnorm=print_format=json`、Pillow contact sheet / frame extract；结果在 `production/qa/`。

### D. 成本与效率

| 项目 | 记录 |
|---|---|
| 总耗时 | 2026-12-20 16:10:20 → 16:35:36 CST，约 **25 分 16 秒**（含检索/下载/两轮渲染/QA） |
| 最终渲染 | **70.8s**（shots 29.05s + master 41.75s）；此前首轮全流程渲染另约 68s（已因 QA 修复重做） |
| 下载 | 约 1.0GB 候选；多为并行，耗时约数分钟，是最大 wall-clock 项之一 |
| 外部 API / 费用 | **¥0**；无付费调用、无充值、无购买；Pexels/Coverr 为免费许可 |
| 模型调用次数 | 界面未给精确 count；本会话有多次 DSH 推理/工具回合；`web_search` 约 6 次 |
| Token | **不可获得**（当前界面未显示本轮 token 明细；不猜测） |
| 人工介入 | 0 次额外人工指令（初始 brief 后全自主；两处 QA 问题是自行发现并重做） |
| 最耗时/最贵 | 素材下载 > master H.264 编码 41.75s > 逐 shot 渲染/素材分析；无付费服务 |

### E. 可复用策略与 MAICut 沉淀判断

**1) 直接复用（本次已有证据）**

- `timeline.json` 这种“shot 边界 + 来源 + 截取区间 + 文案层”的可读编辑清单。
- `build_overlays.py` 的 1080×1920 字幕模板：分级字号、行距、阴影、底部 scrim、中英双语、safe area。
- `build_video.py` 的 per-shot normalize→graphics→xfade→loudnorm→x264 的命令构造与 0.3s transition/边界计算。
- QA 模板：ffprobe、full decode、blackdetect、loudnorm、音频 RMS(fade 验证)、24 帧 contact sheet、关键帧全尺寸抽检。

**2) 值得接入 MAICut（建议，不是已授权产品决定）**

- 只读“素材候选 contact sheet + 规格表”能力；选素材前先看画面，能显著减少盲选。
- 基于编辑清单（shot-level）的渲染/确认层；能在 30s 概念片这种低风险场景复现。
- 响度标准化、首尾 fade 的音频 QA。
- Pexels/Coverr 这类**可商用、可回溯**素材的 source manifest/许可字段。
- “素材推荐 + 自动粗剪”可做为 P2/P3 实验项；不主张现在就接外部生成模型。

**3) 可以被现有工具替代/不需要新增的**

- 现有的 FFmpeg/ffprobe、MAICut 素材库、`build/music.json` 足够做这种编辑；
- 不需要造一个新的“视频生成”平台；不需要 Remotion 或云服务才能完成；
- 不需要 Redis/队列/多用户等架构。

**4) 可沉淀为策略（复用一次已验证、需多次样本才能升级为成熟工作流）**

- 30s 短片的情感模板：问题钩子 → 地理沉浸 → 人物动作 → 转折/惊喜 → CTA → 品牌。
- 镜头角色：hook (航拍) / immersion (雾林瀑布) / action (SUP) / texture (水声/河道) / pay-off (瀑布) / CTA。
- 字幕模板与镜头时长（3.6–5.1s/镜）、按 0.6s 拍点边界、0.3s dissolve、50/50裁剪测试。
- 色彩统一：统一增强绿/青、暖高光、底部 scrim；静帧慢推避免幻灯片感。

**5) 可转化为确定性自动化**

- 素材探测、规格筛、抽帧 contact sheet、crop 检查、shot 裁切/统一帧率、按参数生成 overlay、xfade、响度、黑场/解码/帧数检查、source manifest 生成——**本次已有实际执行证据**。
- 输入一个 JSON 编辑单，脚本就能产出预览；这部分可以离线复现，不依赖模型。

**6) 仍需要 Agent 判断**

- 故事结构、情绪转折、钩子句子、哪句不好、哪个镜头有传播力；
- 素材语义理解（为什么这两秒的 SUP 让人想体验）、是否该换镜、是否太重、是否“欺骗性地点”；
- 音乐适配（无法真听时至少要用元数据/波形审慎评估）；
- 什么时候停、哪些 QA 问题值得重渲、哪些瑕疵不影响目的；
- 权益边界/是否需要用免责声明。

**7) 下次降低成本的方法**

- 保存可复用模板（overlay、时间线、shot list、QA 脚本）与音乐/素材标签库；
- 第一次就把 crop 和视频候选做 contact sheet，减少下载量（先预览分辨率/缩略图再下 4K）；
- 只下载最终剪辑需要的短段（Pexels 支持 Range/可后续 `-ss`），对长素材先做 540p proxy；
- 同主题 shot 库复用、文字模板复用、不需要每次调用图像生成；
- 首轮 preview 540p → 通过后再 1080p master；复用已有源片段与裁剪，不重复下载。
- 用确定性脚本做机械部分，模型只在创意/审美/审核节点介入。

**成熟度边界**：本次只有 **1 条成片、1 次成功**。上述是“可复用策略 + 已执行的本地自动化”；不是已证明稳定的 MAICut 工作流。没有做多轮人群测试、平台发布数据或第二次独立复现。不要据此宣称产品化或正式采用。

### F. 对已知 MAICut 状态的影响

- 没有修改 MAICut 的 `src/`、`remotion/`、main 或 Workbench state/round。
- 新增内容只在 `experiments/EXPERIMENT-01/`（实验资料，未提交、未合入）。
- 既有 67 个 untracked 文件维持不动。此实验不构成架构变更、正式生产工作流采纳或开发授权。

## L3 — 证据

| 文件 | 说明 / SHA-256 |
|---|---|
| `DELIVERABLES/MAICUT_EXPERIMENT-01_RAINFOREST_SUP_30s_1080x1920.mp4` | final; SHA `3b6f709132d75fac1429374f30f020d52ae1210adebfddb9d841f32ef8c94e79`; 38,646,012 B |
| `production/timeline.json` | shot timeline; SHA `cdfd278bc0cc453123f7664366eaa70ac4fc24630a7a5702298894d1c716942e` |
| `production/MAICUT_EXPERIMENT-01_RAINFOREST_SUP.srt` | 8-caption SRT; SHA `22a5964caacf9a4a1468ac21b04277aaa70da6404163c6dd4b88601082541f4b` |
| `production/build_video.py` / `build_overlays.py` | reproducible pipeline; SHA `5cf2b501622744abbce6139e825644bad1fbfb759b4ae138345da4721f0bf16a` / `91b5b85156aa765c4ef37caeea018e1d475dbd7b73b2ecd63511058a1d65d36f` |
| `production/build_video.log` | 最终 v2 重渲这一轮的实际 shots/master 命令、耗时、ffprobe（首轮日志已被该轮覆盖） |
| `production/qa/qa_summary.json` | ffprobe/QA/loudness/blackdetect summary |
| `production/qa/final_contact_sheet_v2.jpg` | 24 帧 QA contact sheet（v2，已重渲修复） |
| `production/qa/frame_v2_1.8.jpg`, `frame_v2_16.4.jpg`, `frame_v2_27.5.jpg` | 关键全尺寸帧（hook、SUP、片尾） |
| `production/shots/shot_01..08.mp4` | 8 个带字幕中间 shots（1080×1920，30fps） |
| `production/overlays/overlay_01..08.png` | 8 个字幕/排版层 RGBA 1080×1920 |
| `source_candidates/source_manifest.csv` | 所有候选素材、作者、授权、使用镜头 |
| `production/qa/ffprobe_final_v2.json`, `loudness_v2.txt`, `blackdetect_v2.txt`, `decode_errors_v2.txt` | 最终规格/响度/黑场/解码校验原始输出 |

**流程证据摘要**

- `ffprobe`: 1080×1920, 30/1 fps, 900 frames, 30.000s, h264, yuv420p; AAC 48k, stereo, 192512 bps; 10.3 Mbps.
- decode: exit 0, no stderr.
- blackdetect: `26.166667–26.266667` 0.1s（fadeblack transition）; `29.866667–29.966667` 0.1s（end fade）——均预期，无其它黑场.
- loudnorm: input_i −13.72 LUFS; input_tp −0.80 dBTP; input_lra 2.70 LU.
- Audio RMS: 0.023→0.252 in first second (fade-in works), 29s→0.004 last 0.1s (fade-out works), no loudnorm re-lift.
- Pixel text QA: preview => found endcard overlap 17px; shifted subtitle/rule; fixed. SUP crop tightened (810×1440 at 400,850), full re-render; final check passed.
- Tool call trace: this DSH session tool log + `production/build_video.log`; no black-box generative call (failed generate_image produced no image). All source licenses recorded in manifest and footer.
