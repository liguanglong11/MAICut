# E4-A 执行记录 00 — 路线自查与探索

- 日期：2026-12-20 夜 → 2026-12-21 01:07（Asia/Shanghai）
- 任务：EXPERIMENT-04 / E4-A **LUMA 折叠台灯** 25s 16:9 + 15s 9:16 虚构产品广告
- 执行位置：`experiment-04-e4a-execution-20261221` 分支（从 E4 Round09 state `1c564ce8…` 起）
- **性质：Harness-only 的内容/制作探索。不是 MAICut 产品原生能力验证；没有使用 MAICut 产品 API/界面生成任何最终素材或成片。**
- 边界遵循：不发布；不改 main；不改产品代码；不购买/订阅；不编数据；全部品牌/产品为虚构并标注 `FICTIONAL EXERCISE`。

## 1. 状态恢复（执行前的真实起点）

上一轮末状态（current r15 / Round09）的要点：
- EXPERIMENT-04 设计已通过方案层面的 Round08 审查（PASS_WITH_FINDINGS），F-01/F-02 已修设计但 Round08 R-01 仍 `pending_human_confirmation`；未设 CHATGPT_REVIEWED/HUMAN_ACCEPTED（需 Human 命令）。
- F-02 后：当前 MAICut 产品不能产品原生完成任何 E4 完整场景（G-01…G-09）；D-0 FAIL。之前明确 **P0/P1/P2 未授权**。
- **本条 Human 指令是新的执行授权**：正式推进 E4-A，明确“**首先验证实际视频生产方法，不要求所有制作过程必须通过 MAICut 当前产品界面完成**”，并要求如实区分产品原生/产品集成/Harness 外部。因此本轮按 **Harness-only** 轨道实际制作，绝不能计为 MAICut 产品能力。
- 未修改 Round08/09 的历史状态；本轮写新的执行 round。

## 2. 历史工作流（必须继承失败、不能机械复制）

| 实验 | 历史实际工作流 | 实际结果/失败教训 |
|---|---|---|
| EXP-01 | Pexels stock 视频/图片（8个镜头）→ Pillow 字幕层 → FFmpeg 裁切/调色/zoompan/xfade → 本地音乐；无人声 | 技术可播放，但素材跨地点拼接，不能证明真实雨林 SUP；无配音、没有用户验证。属于“stock素材混剪”。 |
| EXP-02 | Pexels 素材 + `edge-tts` 中文旁白 + 大量 overlay/大字字幕/CTA + FFmpeg → 两个平台版本 | 被审“AI味重、偏商业广告、不自然；技术样片、内容不通过”。失败根因：无真实对标/真实素材/用户验证，把“讲信息+大字+旁白”当内容；把技术指标当质量。 |
| EXP-03 | 只做研究/方案，无新制作 | 从真实评论得到“具体 viewer task vs 情绪代入”等假设；未得到产品级验证。 |

**本轮明确不复刻**：不用 stock/Pexels 作为主画面；不做“大字复述旁白”的海报式视频；不把技术指标/自己觉得好当质量结论；不把 Harness 完成算产品能力。
继承的硬教训：质量评价先于技术交付；所有素材自证可追溯；不造假；需要独立盲评（本轮尚未满足，见03）。

## 3. 本轮选了哪条路线：原创 3D 程序化产品电影

**Concept：**《A Little Dusk / 一小片黄昏》
用一盏虚构的 LUMA 折叠灯，把“夜晚很长”变成“开灯后桌上的一小片黄昏”，以折叠/握住/带走收束到“把黄昏，带在身边”。

**实现路线（实际）：**
1. 自己用 Three.js 写 LUMA 的 3D 几何：奶油白底座、四段胶囊形折叠臂、5个黄铜铰链、圆触控/指示灯、USB‑C口、鼠尾草绿 lathe 灯罩、内发光盘、遮光罩、暗色圆台、环境反射、点/聚光、阴影、微粒、薄雾。
2. 时间函数决定 `openness`(0折叠→1展开)、`lampLevel`、`tempMode`(2700→4000→6500K)、相机运动、镜头光效、文本进/出；用 headless Chrome + Three.js WebGL 逐帧渲染，**每帧截图→ffmpeg libx264**。
3. HTML/CSS 排版与片内大字/小字：中文宋体 headline、英文 sans/衬线小字、金属色细线、FICTIONAL 标签；竖屏/横屏各一套排版位置。
4. 原创程序化配乐与音效：numpy 加法合成 felt-piano、pad、低频、bell/chime、whoosh、click、reverb；用 numpy FFT 卷积混响；按旁白能量做轻微 ducking；ffmpeg loudnorm。
5. TTS：`edge-tts` 的 `zh-CN-XiaoxiaoNeural`（Warm），rate -2%、pitch -2Hz；同一音色做25s和15s旁白；**不是真人声**。
6. 终片：先做25s/750frame、15s/450frame的video-only H.264，再 mux AAC；最后发现初次编码是 yuvj420p/full/bt470bg，重编码为 **yuv420p/TV/bt709**；SRT由语音波形起止生成。

### 3.1 为什么这算实质性新路线（不是换工具名）

| 轴 | 历史（EX-01/02） | 本轮 E4-A |
|---|---|---|
| 素材来源 | 现成 stock 图片/视频或本地旧素材 | **从零构建的原创 3D 产品几何**，全部镜头由同一模型渲染；没有 stock、没有真实素材冒充 |
| 核心制作方法 | 素材裁切+静态 overlay+FFmpeg zoompan/xfade | **实时 3D 光照/相机/关节折叠+逐帧程序化合成**；镜头展开、色温变化是模型动画而非贴图 |
| 创意组织 | 多段素材+大字/观点卡拼装 | 从一处“折叠/点亮”机械动作生出整条故事，同一产品持续占主视点 |
| 声音 | 本地 BGM+常见 TTS；无系统化设计 | **原创程序化 score+专属 click/whoosh/chime/ducking**；原创音乐无第三方授权依赖 |
| 双画幅 | 通常是分别剪成两条 | 同一产品世界动作+双画幅重构；竖屏另写句式与镜头（不是裁切横屏） |
| 评价准备 | 曾把技术 QA/自评当内容成功 | 先写死 03 的硬门禁+0–4锚点+唯一决策树；自评明确不冒充独立审查；接受 UNRESOLVED 的保守结论 |

**低层复用声明**：FFmpeg（编码/QA）、Pillow（联系表/检查）、既有 Chrome headless/Playwright 路径、系统字体、numpy 是通用基础工具，复用是因为它们只承担底层编码/测量，不是上一轮创意工作流的复制。**没有使用 EXP-01/02 的任何成片素材、叠加层、脚本或音乐。**

## 4. 探索过但没有采用/失败的路（如实记录）

1. **DSH `generate_image`**：实际调用失败——`generate_image requires the Google Gemini API key; configure it in Settings > Plugins > Image generation.` 当前会话无法使用；
2. **Pollinations 免费端点**：一次 512×512 的 `sana` 试图出来了，但灯体变成双底座/形状不符合虚构设计、包含服务水印和低分辨率，达不到“商业广告主视觉”要求；随后 `model=flux`/更大请求返回 HTTP 402（`FREE_LIMIT`，45秒1张；flux 付费墙）。**没有付费绕过**。因此不采用 Sana 成片，只保留失败认知。
3. **没有尝试/购买**：Sora/Veo/Seedance/Kling/Runway 等（公开价研究见 E4 design 04；本轮没有 API key/预算，不做）。
4. **没有走**：stock 翻新、把旧 EXP-01/02 footage 做重复剪辑、静态图片+大字卡片演示。

本次真正获胜路线是经过 2 次失败探索后转向的 **WebGL 3D 自建**；这一点是“工具探索”的真实结果，不是预设。

## 5. 边界：不能怎么称呼这次结果

- 这是 **Harness-only**；本轮没有调用任何 MAICut 产品 endpoint/UI 去完成成片，也不是产品已具备该能力。
- 不能把它升为产品 L1–L4；按05/07，仍为 **H1 Harness integration demo**（非 MAICut 产品能力）。
- 不发布、不出售、不当真实品牌宣传；虚构产品名/规格只在任务设定内。
- 评价方面：已完成技术 QA 与作者自审，但**没有独立盲评、没有人耳听评**（见03），正式 03 判定 ≠ PASS。
