# E4-A 执行记录 02 — 实际制作过程、耗时与成本

## 1. 环境与实际工具

| 工具 | 实际用途 | 费用/限制 |
|---|---|---|
| Node v20.19.5 + Three.js 0.187.0 | 原创 LUMA 3D 模型、灯光/相机/粒子、逐帧 WebGL | OSS，无付费；three 安装于 `production/node_modules`（gitignored） |
| 本地 Chrome headless shell + Playwright | 以 1920×1080 / 1080×1920 加载页面，逐帧取截图 | 免费，本地，来自既有 `/tmp` 环境 |
| Python3.12 + numpy 2.3.5 | 原创 score/SFX 合成、混音、FFT混响、voice timing | 免费 |
| Python/Pillow | 联系表/QA/preview | 免费 |
| edge-tts（通过 pip 装到 `/tmp/e04_pydeps`，不写入产品） | 中文旁白 `zh-CN-XiaoxiaoNeural` rate −2%、pitch −2Hz | 免费线上TTS；微软服务条款不属本实验审查；不商业使用 |
| FFmpeg 9.1 + ffprobe | 编码/重编码、mux、loudnorm、decode、ffprobe、黑场/冻结/响度 | 免费 |
| 系统字体 Songti SC / Avenir Next / Baskerville | 画面排版 | 系统字体，仅本地练习 |
| DSH `generate_image` | 尝试；**失败**：requires Google Gemini API key（未配置） | 未产生图像/未付费 |
| Pollinations 免费端点 `sana` | 生成一张 512×512 の测试产品图 | 免费；每45秒1张；`flux` 402付费。**未用于成片** |

**未用**：stock videos、EXP-01/02 的音/画/文案素材、真实品牌/真人、付费图像/视频/TTS API、付费音乐、产品API/UI生成内容。
**底层复用**：FFmpeg/Pillow/Chrome+Playwright/numpy/系统字体是基础工具，不承载旧“stock+大字+TTS”的创意路线；成片里没有旧素材/旧BGM/旧脚本。

## 2. 实际生产步骤（时间顺序）

1. **状态恢复**：读 current r15、D-07/08、E4 各文档；读 EXP-01 report、EXP-02 production README/review 摘录，抽取上一轮实际路线与失败。
2. **路线探索**：调用 `generate_image`（失败于无 Google key）；curl Pollinations 得到一张512×512 `sana` 图（双底座、形状不符、带水印）—放弃；`flux`/大请求 HTTP402 免费限制——不付费。决定自建 Three.js WebGL 3D 场景。实际最小 WebGL测试成功（TorusKnot 960×540，2.7s）。
3. **3D 模型/光照**：写 `production/scene.html`：原创完全可折叠的 LUMA 几何/材质/发光/桌面/环境光/粒子/体积薄雾+dust+glow；加载 RoomEnvironment 和 RoundedBox。
4. **预览/迭代**：
   - 第一轮：灯罩过曝/绿色消失；
   - 第二轮：降低 lamp 强度/内发光，颜色回来但整体仍白；
   - 第三轮：曝光、key、lamp、内发光、green色、亮度都下调；定稿。
   - timeline 预览：30张左右静帧→发现 endcard 的 LUMA 与灯体重叠；做两轮 camera 测试（hA–hF/vA–vF）→ hD/vD 选择：横屏target x=1.0把产品移左；竖屏相机拉远/target y=.3上移留落版区。
   - 文字修正：`USB-C / ALL DAY` → `USB-C / 8H MAX`（不超 brief），重渲竖屏。
5. **旁白**：edge-tts 做 3 轮时长测试（−6%、−2%、竖屏缩短/品牌句缩短）；最终25s旁白6句、15s旁白5句；保持同音色。语音起止由波形阈值实测写入json。
6. **原创声音**：`build_audio.py`（numpy）生成 pad(6段和声)、felt-piano动机、sub bass、bell/chime、whoosh、click、air；做 FFT卷积立体声混响、旁白ducking；两版各自混音→loudnorm。
7. **逐帧渲染**：`preview_states.cjs`/`preview_times.cjs` → 最终 `render_final.cjs`；Playwright逐帧 `renderAt(t)`→screenshot JPEG q94→ffmpeg image2pipe libx264 CRF15；横屏750帧，竖屏450帧。
8. **音频 mux**：video copy + AAC 192k/48k stereo；SRT由语音timing生成；poster截帧。
9. **发现并修错**：首次 mux 写成 `yuvj420p/pc/bt470bg`，不符合设计→重编码为 `yuv420p/tv/bt709`（scale in_range=full/in_matrix≈bt601→out=tv/bt709）；替换final。
10. **QA**：ffprobe、decode、ebur128、blackdetect、freezedetect、SRT timing、final contact sheets；见03。
11. **清理**：删除重复中间大文件（noaudio/bt709 copy）；保留最终mp4/SRT/poster/QA logs/scripts。

## 3. 失败/低效及原因（不是只报成功的）

| 失败/问题 | 原因 | 处理 |
|---|---|---|
| DSH图像生成失败 | 未配置 Google Gemini key；系统“default provider”不等于可用凭证 | 不绕/不买，换路线 |
| Pollinations测试图不可用 | 512×512、灯体变双底座、非我们虚构设计、带服务水印、45秒1张；flux返回402 | 放弃，不用于成片 |
| 第一轮灯光过曝 | lamp spot 65/point8.5、内发光/盘亮度高、ACES曝光高 | 大幅下调并按light level显式缩，3轮预览 |
| 灯罩绿色看不见 | 内发光+强灯泛白 | 降灯强度、内发光、调绿/奶油材质 |
| Endcard 产品/文字重叠 | h原 target[x=.15]产品居中；竖屏原机位产品占中下 | 用多组相机测试选 hD/vD；改 end block top |
| TTS过长（−6%总20.9s；−2%竖屏长篇也超时） | 文案+语速不适合时长 | 减少/缩短句、同音色重录；竖屏 tagline 只留屏显 |
| 首次编码颜色不符设计 | JPEG截图→h264自动 yuvj420p/full/bt470bg | 重编码为 tv/bt709/yuv420p；验证 |
| Mux命令错误 | 误写变量 `V=h:/Users/...`（错误路径） | 修正路径重新 mux；已有中间件未坏 |
| `USB-C / ALL DAY` 有过度承诺味道 | 文案自造词，超出最长8小时 brief | 改成“USB-C / 8H MAX”，竖屏重渲重mux |
| 审核证据缺口 | 没有独立盲评/人耳听评；作者自己评 | 不宣称正式PASS；03正式=UNRESOLVED；留待 ChatGPT/Human |

## 4. 耗时（本次会话真实测量/日志）

- 任务开始：**2026-12-21 00:38:41 +08:00**；最终技术QA完成：**01:07:00 +08:00** → **28分19秒 wall-clock**（含读文档、模型探索、3D/音频编码、两次整版渲染、音频/QA；不包含此后写报告/Workbench交接）。
- 逐帧渲染（`qa/render_h.log`）：h **257.4s** for 750 frames (0.343s/frame, 125.8MB jpeg stream; ffmpeg libx264 included)。
- 竖屏最终重渲（`qa/render_v_v2.log`）：**173.5s** for 450 frames (0.386s/frame, 84.1MB stream)。（之前一次173.0s因文字修正被替换）
- 重编码 bt709：额外约1分钟以内；measured not separately saved.
- 总渲染（前后场帧）约 **431s (7分11秒)**，占整体最大一块。
- 其他为阅读/生成/预览/全量QA，按上wall-clock统计。
- 未测量机器 token/agent思考成本（无账单）；不把估计伪称实际计费。

## 5. 实际花费

- **付费 API / 订阅 / 采购：US$0**。
- `generate_image` 调用失败，无生成费用；Pollinations 1张免费；edge-tts免费；npm/Three/FFmpeg等免费。
- 未购买外部音乐/素材/字体/云渲染。没有成本转账/发票。
- 如果有人力/设备折旧费用，未计/不属于 API 直接成本。

## 6. 文件/可复跑入口

- `production/scene.html` — 3D+typography；`?format=h|v`，`window.renderAt(t)`。
- `production/render_final.cjs` — 逐帧 Playwright→ffmpeg；需 `require` 指向本机 Playwright；Chrome路径在脚本内。
- `production/build_audio.py` — TTS files → 原创 score/mix；`audio_src/*.mp3` + `audio_src/voice_*_timeline.json`。
- `production/build_srt.py` — 由 voice timeline 生成 SRT。
- `production/package.json` — three 0.187依赖；没有把node_modules提交（gitignore）。
- `qa/` — 全部预览/日志/结果；`deliverables/` — final。

## 7. 实际输出的规格

| 文件 | 时长 | 画幅/fps | 帧 | 视频 | 音频 | size |
|---|---:|---|---:|---|---|---:|
| LUMA_E4A_25s_16x9_1920x1080_30fps.mp4 | 25.000s | 1920×1080/30 | 750 | h264 yuv420p tv bt709 CRF15 | AAC 48k stereo 192k | 23,934,448B |
| LUMA_E4A_15s_9x16_1080x1920_30fps.mp4 | 15.000s | 1080×1920/30 | 450 | 同上 | 同上 | 15,690,358B（重渲后） |

（精确当前大小/哈希以 `qa/final/` 与 `qa/checksums` 为准；见03。）
