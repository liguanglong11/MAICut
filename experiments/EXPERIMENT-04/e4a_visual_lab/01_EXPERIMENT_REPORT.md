# 01 — 实验设计、实际结果与 13 问

## A. 边界与状态恢复

- 新任务授权：2026-12-21 Human 的 **E4-A Visual Technology Lab** 任务书（将记 D-20261221-02）。它是视觉技术探索，Harness-only H1，**不是 MAICut 产品原生能力验证**。不发布、不改 main、不改产品代码、不购买/订阅、不绕过访问限制。
- 起始 state：current r18；分支 `experiment-04-e4a-visual-lab-20261221`（从 E4-A execution 的 e0e7123 起）。
- 沿用 E4-A 的 LUMA 产品：奶油白折叠臂/圆底座、鼠尾草绿罩、黄铜铰链、2700/4000/6500K、USB-C、最长8h；**本轮不重新探索文案/故事**。
- 不沿用上一轮成片/字幕作为这次的结果；只使用 prior 3D 材质/相机产出的干净参考静帧与 3D baseline（作为对照）。
- 上一轮 Human 反馈的“转场卡点”教训本轮采用：章节之间用 **0.22–0.25s fade through black**，两个片段的完整动作不跨 cut 改状态；不做同布景近似相机的硬切。
- 本轮到 final QA 的 wall-clock：保留文件最早 01:36:42 → final 02:01:12 **约24.5分钟**（从状态恢复到首文件稍早；不含随后报告/Workbench）。最终片实际 **40.4667s**。

## B. 同一产品、同题公平性

**共同输入**：`evidence/inputs/luma_ref_h_folded.jpg` — 干净、无标题的 3D 折叠态 LUMA（1920×1080）。
验证：3D baseline 的首帧/末帧与 `luma_ref_h_folded.jpg`/`luma_ref_h_open.jpg` 的逐像素 MAE 分别 **0.27/255 与 0.39/255**（同参考相机/同状态）。

**共同目标 prompt（直接AI与3D baseline的视觉目标）**：折叠LUMA→四段臂展开→绿罩升起→暖光亮起；保持同一形状、配色、底座、构图；photorealistic commercial，无文字/无真人。

| 路线 | 实际输入 | 实际方法/工具 | 实际结果 | 可比性/限制 |
|---|---|---|---|---|
| **A 3D baseline** | 同一 3D 模型/初始 folded camera | Three.js 同一场景逐帧、setSceneStatic；97f/4.04s/24fps，本地渲染；相机从 folded 参考到 open hero，lighting 同步 | **成功**：三段式折→展开→暖光；1920×1080 24fps 97f | 控制/结构参照；不是AI重绘 |
| **B 直接 AI** | **同一 folded 参考图** + 同目标 prompt | Upsampler.com 匿名网页，LTX 2.5，16:9，2s；浏览器上传文件/填prompt/点Generate；768×448 24fps 49f + AAC | **成功**：2.04s 实际片段，能展开并点亮，但结构变成两根支杆 | **只是同起点/同目标，不是同步时长A/B**：AI 2.04s vs 3D 4.04s；无纯文生对照 |
| **C 3D→AI视频** | **同一 3D 97帧动画**（Source video）+ LUMA 3D hero 风格图 + “photoreal commercial product photography” prompt | HuggingFace Space `ltx23-restyle-ic-lora`（LTX-2.3 ReStyle IC-LoRA）网页上传/提交 | **未获输出**：`ZeroGPU quota (240s requested vs −120s left)` | 不能评价效果；未把输入当结果 |
| **D 3D→AI图像** | 同一 3D hero 仍（open pose） + “turn this 3D render into photoreal commercial photo” prompt | ① Upsampler Image Editor（Qwen Image Edit）② Qwen/Qwen-Image-Edit-2511 HF Space ③ Pollinations image edit API | **未获输出**：Upsampler “today’s free runs used”；HF ZeroGPU `360s vs −180s left`；Pollinations 403 kontext需API key | 不能评价效果 |
| **E 其他（Harness发现）** | 同一 3D animation/hero | ① Upsampler AI Video Upscaler·Real-ESRGAN on-device ② Depth Anything V2 / 3D Parallax on-device | **未完成**：upscaler 到46%时 CPU “about 13 minutes left”，窗口结束；parallax 本地路径未跑完 | 不计成功；仅过程证据 |

**额外尝试（不是成功路线）**：Movoa Guest Photo-to-video（MiniMax H3，4s/480p/16:9，prompt同义）：点击“Make it free”后页面变“Sign in to make this clip / Free clip used”；因我们的自动化误判文案在16.7s关闭，**没取回结果**。不把它当输出。Vheer/Bylo/Playground/豆包/即梦/可灵等只做页面/登录调查（见01 Q2-4、03）。

## CUA 情况

- `cua.getCapabilities()`：macOS，accessibility/screenRecording = true，sessionLocked=false，systemInput=false（可用 app-level keyboard/window-directed）。
- `cua.getApp('com.apple.Safari')` → **APP_ACCESS_TIMED_OUT**: approval request for Safari timed out without a user response. 按技能规则未重试该 app。Chrome/Edge 不在 CUA findApps 列表。
- 因此本轮的“网页产品实际操作”全部是 **Playwright 驱动 Chrome-headless-shell**：真实打开网页、上传文件、填prompt、点按钮、等待、下载；**不是 CUA、也不计 Computer Use 成果**。实际CUA成绩只有 capability检查 + 1次被拒的app访问申请。
- 7个候选站网页：HuggingFace Space (compare/restyle/Qwen)、Upsampler(video/image editor/upscaler/parallax), Vheer, Movoa, 即梦, 豆包, 可灵, Boho/Bylo, Playground 等；截图/可见文本在 `evidence/web/`。

## C. 结果细节（本次实际得到的）

### A 3D baseline（成功）
- 97帧/4.04s、1920×1080 24fps、H.264 yuv420p；无音频源。
- 4段臂/铰链/罩/暖光连续；材质/光仍是 CG。
- 本地渲染：前次完整运行从首帧到末帧 **23秒**（01:43:37→01:44:00）；最终版在相同脚本、修正clamp和viewport后重渲（已清掉逐帧目录，未保留独立秒表）。
- 一次错机位版本被丢弃并移入 `failed_attempts/`；一次NaN/空帧被丢弃；最终版是 `deliverables/clips/01…`，其起始帧=used folded reference.

### B Direct AI / Upsampler LTX 2.5（成功）
- `deliverables/clips/02_direct_ai_LTX25_unfold.mp4`：**768×448, 24fps, 49 frames, 2.041667s, H.264 + AAC, 124,463B**。
- **提交至截图看到“YOUR RESULT IS READY”≤246.3s**；我没点“See result”（后来才发现 CTA），脚本又空等到486.8s上限；之后从挂到的 `upsampler-ltx-2-5.hf.space/gradio_api/file=…tmp7xcqeajf.mp4` 下载，文件确实是输出（内容是我们折叠→亮灯的结果，非示例）。
- 观察：展开、亮灯、反射/光更柔；**四段臂→两根支杆，铰链消失，罩/底座比例变化**；不是可用的真实 LUMA。
- 匿名免费额度：**1次可用；之后到“today’s free runs used”**。没有付费。Upsampler 页面说免费输出约480–512p（我们得到768×448），无水印。

### 失败路线（有真实尝试，无输出，不评分）
- 3D→AI视频 HF restyle：两次；第一次我们上传视频后image input locator失效（没点击）；第二次上传+submit → **ZeroGPU quota error 20.7s**。输入97f 3D动画+3D hero风格图。`evidence/outputs/restyle_3d_to_ai_ltx23.json`。
- 3D→AI图像 Upsampler：两次（第一次提前误解浏览器等待/示例图为结果；第二次300s后看到“free runs used”墙）；未生成。`ai_image_edit_hero_qwen.json`。
- Qwen Image Edit Space：1次提交→18.6s内 `ZeroGPU quota (360s vs −180s left)`；`ai_image_edit_hero_qwen2111.json`。
- Pollinations：模型列表200；旧端点`model=kontext` → 403 `requires a Pollinations API key`。
- Movoa：两次；2nd点击后`Free clip used. Sign in to make this clip`、`Sign in: clips stay free every day`；无结果。
- Upsampler upscaler：Real-ESRGAN on-device 46% after ~2min, “no graphics card → CPU · about 13 minutes left”，我的窗口结束，kill；无输出。`upscaler_poll24.jpg`。
- Parallax：今日免费配额弹窗提供 on-device fallback，但没实际跑完；无输出。`other_parallax_ai_depth.json`。
- 其他 login/网页：豆包（登录按钮/新用户30天宣传）、即梦（登录/付费积分、Seedance2.5可见）、可灵（kling.ai迁移/登录）、Vheer（登录后生成）、Bylo（Sign in）、Playground（403）、HF compare（Sign in with HuggingFace）；未取得生成输出。

## D. 13问逐条回答

1. **实际测试了哪些路线？** A 3D baseline（成功）；B 直接AI LTX2.5（成功，768×448）；C 3D动画→AI视频restyle（实际提交后ZeroGPU额度拒绝，无输出）；D 3D静帧→AI图像编辑（3个渠道均额度/权限失败）；E 自主其他路线：AI upscaler/本地depth parallax（尝试未完成）；另尝试 Movoa 直接AI（免费clip已用，结果丢失）、HF compare（仅登录页）、Pollinations API（403）。
2. **哪些通过网页 Computer Use 完成？** **无**。CUA Safari permission timed out；网页实际操作是Playwright，不计CUA。诚实说：这项“必须探索”未达标。
3. **哪些通过 API/CLI 完成？** 实际成功的本地：Three.js 97帧渲染、FFmpeg编码、numpy音频、lab-final assembly。网页 API：Pollinations models列表成功但edit403；无HF token。**没有通过付费API生成**。
4. **可用免费体验渠道？限制？** Upsampler匿名队列确实产出1段2s LTX2.5片段（无水印，480-512p范围；“free runs”按日共享，用尽后 premium）。Movoa匿名1个4s 480p clip（用后要求登录；我们没取回）。HF Spaces ZeroGPU匿名都是负余额（restyle 240s请求 vs −120s left；Qwen 360 vs −180）。Vheer/即梦/可灵/豆包/Bylo要登录；Playground403；Pollinations edit需API key；本地upscaler免费但CPU13分钟。**“无登录”不等于有可用额度**。
5. **哪种真实感最好？** 有实际输出的只有A/B。Direct AI 的**暖光/反射/光晕**更像产品摄影；但它的结构错误很大、整体真实感被破坏。3D baseline干净但明显CG。未得到3D→AI重绘，不能猜它更好。
6. **产品一致性最好？** 3D baseline（同一几何、四段臂、铰链、罩形保持）；Direct AI 一致性差（四段→两根，铰链消失、比例/罩形/底座漂移）。
7. **动态效果最好？** 3D baseline（连续展开+灯光，几何稳定）。Direct AI也能连续展开、速度至少同长2s，但动作从滑动变支杆撑起的感觉；结构错了，因此不能叫更好的产品动态。重绘路线无输出不可评。
8. **制作效率最高？** 3D baseline本地23s/97帧（3D渲染）；Direct AI 从提交到截图看到 result ≤4.1min（加排队），还有一次误点/等待成本；图像/重绘路线0输出（无有效效率）。**整体阅读/制作wall-clock约24.5min**，其中大量是工具调查/失败等待。
9. **实际成本最低？** 全部$0 paid；3D/本地upscaler/Parallax本地免费但CPU/时间高；直接AI免费额度但一次即尽；所以“钱”都是$0，**总成本（时间+额度）3D baseline最低**。
10. **3D模型给AI带来多少额外价值？** 本次能说：给了**同一个起点、构图、身份、配色**（我们把3D静帧当参考图）；但**没有锁住运动中的几何**（直接AI把四段变两根）。没有纯文本/no-3D基线，所以不能量化“纯AI vs 3D参考”的差异；不能声称3D已经带来稳定一致。
11. **纯AI参考图生成视频能否达到/超过本轮3D？** 本轮 `ref still→LTX2.5` 没达到整体：真实感（光）是更像摄影，但产品一致性/几何失败，无法作为LUMA。不能下一般性结论；只说明现阶段“参考图→直接AI”不够。
12. **哪些方法值得沉淀，哪些淘汰？** 值得：3D baseline当可控参照/结构锁；同一起始静帧的同题对照；真实上传+真实等待+日志；失败额度记录；转场fade规则。暂时淘汰/不要依赖：未经验证的“免费无登录=无限”；把“生成完成”当产品成功；只靠reference image/prompt期待几何约束；不要把automation的错误下载当输出。
13. **下一轮最值得挑战？** 先拿可用免费登录额度/签入（Human login节点）做3D→AI video restyle；把 **3D depth/pose/关键帧**送进模型（不只是图片pixel）；测试“3D control+AI light/material”混合；同镜头、同seed、同prompt做公平对照；补独立盲评和消费者听评、可控性和失败成本。

## E. 本轮产物清单

- 主片：`deliverables/LUMA_E4A_VisualTechnologyLab_40s_1920x1080_30fps.mp4`（40.4667s, 1214f, 30fps, 1920×1080, H.264 yuv420p/tv/bt709, AAC 48k stereo, −20.1 LUFS, TP−9.2）。
- 片段：`deliverables/clips/01…mp4` (A), `02…mp4` (B)。**无C/D成功片段**；未伪造。
- `deliverables/poster_visual_tech_lab.jpg`, `contact_lab_final.jpg`, `checksums.sha256`。
- 证据：`evidence/web/`（pages, screenshots, run logs）、`evidence/outputs/`（actual/failed JSON, logs, screens, final metrics）。
- 生产脚本：`production/render_3d_unfold_fixed.cjs`, `make_reference.cjs`, `make_ref_folded.cjs`, `probe_sites.cjs`, 各run脚本，`cards/`，`assemble_lab.py`, `build_lab_audio.py`。
- 详细评价：[02_EVALUATION_AND_LIMITS.md](02_EVALUATION_AND_LIMITS.md)；成本账本：[03_EFFICIENCY_COST_LEDGER.md](03_EFFICIENCY_COST_LEDGER.md)；学习：[04_LEARNINGS_AND_NEXT.md](04_LEARNINGS_AND_NEXT.md)。
