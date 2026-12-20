# 03 — 效率、成本、尝试账本

> 所有金额为实际付费 **US$0**。没有购买/充值/订阅/付费API。
> 机器可读版：`qa/attempt_ledger.json`；原始log/截图在 `evidence/`。
> 时间来自脚本 elapsed、日志或保留文件mtime；未知的就不写假精确。

## 1. 执行方式 / 工具归属

| 方式 | 本轮实际 |
|---|---|
| **Computer Use** | 只完成 `cua.getCapabilities()`（macOS, accessibility/screenrecording true, sessionLocked=false, systemInput=false）；`cua.getApp('com.apple.Safari')` → **APP_ACCESS_TIMED_OUT**（访问审批请求未回）。按技能未重试。**完成数=0**。 |
| **网页实际操作** | **Playwright 驱动的 chrome-headless-shell**：Upsampler、Movoa、HF Spaces（restyle、Qwen）、豆包/即梦/可灵/Vheer/Bylo/Playground等。真实打开、上传、填prompt、点按钮、截图、下载；**不是Computer Use成果**。 |
| **API / CLI** | Pollinations model list（200）→ image edit `kontext`（403需key）；HF Spaces `/gradio_api/info`读取+`gradio_client`（协议JSONDecodeError）；Gradio browser UI则走Playwright。**没有成功的第三方生成API**。本地CLI成功：Three.js+Chrome 97帧、ffmpeg、numpy音频、ffmpeg final裁剪/合成。 |
| **本地/其他** | Upsampler Real-ESRGAN on-device到46%未完成；Depth Anything V2 local未完成；无本地diffusers（没有环境，未尝试装权重）。 |

## 2. 逐路线效率/费用/结果

| 路线 | 工具/模型/入口 | 实际提交/尝试 | 等待/时间 | 实际输出 / 文件 | 实际费用 |
|---|---|---:|---|---|---:|
| 3D baseline | Three.js E4-A 同模型 + Chrome Playwright；`setSceneStatic` + 同参考相机 | 成功97帧；此前3次渲染作废（旧机位/NaN/960空白）→返工3 | 逐帧约23s（前一次完整run，97f）；最终重渲留脚本/日志未单独秒表 | **1920×1080 24fps 97f 4.0417s H.264**；1.31MB；`deliverables/clips/01…mp4` | $0 |
| Direct AI | Upsampler.com · **LTX 2.5** · anonymous | 2次真正生成点击；1次被脚本提前关掉；1次成功 | 第1次21.45s仍在等GPU；第2次 ≤246.3s截图见RESULT READY；因为漏点See result，脚本空等到486.8s后关闭；从捕获的Gradio文件URL补取 | **768×448 24fps 49f 2.041667s H.264+AAC，124,463B**；`deliverables/clips/02…mp4` | $0；1次免费result后“today’s free runs used” |
| Direct AI（另平台） | Movoa · MiniMax H3 · guest | 2次点击（1次误点非提交；1次“Make it free”真实） | 真实提交后约16.7s，页面变成 “Free clip used / Sign in to make this clip”；我们因FAQ里“Clip is ready”误判提前关机，**没取回** | **无输出**（不能算成功） | $0；匿名1 clip已标记used；之后需sign-in |
| 3D→AI视频 | HF Space `ltx23-restyle-ic-lora` · LTX-2.3 ReStyle IC-LoRA · zero-a10g | 真正提交1次；上次只上传没点击（不提交） | 20.7s内返回错误 | **无输出**：`ZeroGPU quota (240s requested vs −120s left)` | $0；匿名ZeroGPU余额不可用 |
| 3D→AI图像（HF） | `Qwen/Qwen-Image-Edit-2511` HF Space · zero-a10g | 1次提交 | 18.6s内返回错误 | **无输出**：`ZeroGPU quota 360s vs −180s left` | $0 |
| 3D→AI图像（Upsampler） | Upsampler Image Editor · Qwen Image Edit 2509 Turbo Lightning | 2次点击；第1次脚本误判提前关（10.6s），第2次等到305.5s | 305.5s至“your prompt and image will be ready in Premium Image Editor / today’s free runs used” | **无输出** | $0；每日free runs耗尽 |
| 3D→AI图像（API） | Pollinations edit | 1次请求 | 立即 HTTP403 | **无输出** | $0 |
| 其他：AI视频转换 | Upsampler AI Video Upscaler · **Real-ESRGAN on-device** | 1次提交 | 约2分钟时46%；页面：no graphics card → CPU; about13 minutes left；我结束窗口并kill | **无输出** | $0；本地CPU慢 |
| 其他：AI depth视差 | Upsampler 3D Parallax · Depth Anything V2 Small | 2次开始；第一次弹“今日free runs已用”并给出on-device选项但没继续；第二次脚本17.7s提前结束 | ~10-18s就停止；无结果 | **无输出** | $0 |
| 网页候选调查 | 豆包、即梦、可灵、Vheer、Bylo、Playground、HF compare、Hugging Face Spaces | 只浏览/点击入口或提交申请；未登录成功；**无实际生成** | 每个几秒-数十秒 | 无 | $0 |

**合计（近似，非唯一分母）**：真实模型/编辑/转换提交约 **11 次**（含2次LTX2.5、2次Image Editor、2次parallax、restyle、Qwen、Movoa、upscaler、Pollinations API）；**最终成功模型输出只有1个直接AI视频**（另有一个3D控制clip）。失败/返工次数：至少8类；误下载3件（astronaut sample、dragon webp、Movoa jack-o-lantern showcase）已弃用；3D baseline 3次作废/重做。
**成功结果的时间：** 3D baseline约23s/97帧；Direct AI提交→看到结果≤246s；实验室整体从最早保留文件01:36:42→final02:01:12=**约24.5分钟**（包含全部调查/失败/等待/卡片/合成；不含之后写报告/Workbench）。
**实际花费：US$0**（所有站点/本地工具均免费层，未充值/订阅/采购；没有产生发票）。**额度成本**：Upsampler今日free runs用尽、Movoa匿名clip用掉、HF ZeroGPU负余额；不付费不绕过。
**“人工时间”**：本任务没有人类操作者；Harness 的浏览器操作是自动化的。Human 未参与登录/验证码（CUA申请超时）。

## 3. CUA 与登录/验证码节点

- Safari 的 CUA 访问审批**超时（未获授权）**：没有实际用CUA操作。不是“平台拒绝内容”。
- 豆包页面见“登录”；即梦“欢迎登录/免费积分”；可灵/ Vheer/Bylo页出现Sign In/登录；HF compare有“Sign in with Hugging Face”。**需要登录/扫码/验证码的节点我们停在门外，没有绕过，没有向用户要密码/验证码。**
- 匿名额度用完的平台（Upsampler/Movoa/HF ZeroGPU）没有充值，也没有尝试绕过。
- 唯一外传：为测试 Pollinations image edit，把自家虚构 LUMA 的 3D 静帧上传到了公共图床（`picgo_upload` → github aipm-artifacts）；图片是我们自己生成的虚构产品图、无真人/无用户数据。

## 4. 输出规格/文件

| 文件 | 规格 | 大小 |
|---|---|---:|
| `deliverables/LUMA_E4A_VisualTechnologyLab_40s_1920x1080_30fps.mp4` | **40.4667s**, 1214f, 30fps, 1920×1080, H.264 yuv420p/tv/bt709, AAC 48k stereo192k, −20.1 LUFS, TP−9.2, LRA5.1, decode0, blackdetect0 | 6,515,607B |
| `deliverables/clips/01_3D_baseline_unfold.mp4` | 1920×1080, 24fps, 97f, 4.0417s, H.264（无音轨） | 1,309,223B |
| `deliverables/clips/02_direct_ai_LTX25_unfold.mp4` | 768×448, 24fps, 49f, 2.0417s, H.264+AAC | 124,463B |
| `deliverables/poster_visual_tech_lab.jpg` | 1920×1080 | 250KB |
| `deliverables/contact_lab_final.jpg` | 2s间隔9×?联系表 | 135KB |
| 3D baseline intermediate | 97 PNG frames已清理（证据脚本/日志留） | — |

主片：`qa_summary.json` 的 sha/尺寸与 `deliverables/checksums.sha256` 一致；已经过 ffprobe/decode/ebur128；未做独立人耳/盲评。
