# EXPERIMENT-04 · E4-A — LUMA《A Little Dusk》执行包

**状态：Harness-only execution (H1)。不是 MAICut 产品原生能力，也未发布。**
**正式质量自审：UNRESOLVED（缺独立人耳/盲评，按 Round09 门禁不得自行 PASS）。**
**实际付费支出：US$0。**
**日期：2026-12-20 夜–12-21 凌晨。** 所有品牌/产品为虚构，画面写有 `FICTIONAL EXERCISE`。

> **ERRATUM / 以 Round21-02 为准**：首次发布的 Round21-01 的 commit/handoff **漏了两个最终 MP4**（根 `.gitignore` 的 `*.mp4` 静默忽略了它们，Workbench当时只验证已跟踪文件）。MP4本地始终存在且哈希一致；现已强制纳入git并新建完整的 **MAICut-20261221-02**。Round21-01 仅保留作历史，请用 [qa/ERRATUM_ROUND21-01.md](qa/ERRATUM_ROUND21-01.md) 与最新 Round21-02。


> **2026-12-21 Human 反馈 / 转场复盘**：Human 认可整体质量但指出转场突然跳/“卡点”。**我自审漏了它**（当时只看静帧contact sheet）；已定位h20.7/v12.6是折叠→亮灯一帧瞬变+同布景硬切，并写 [05_HUMAN_REVIEW_TRANSITION_POSTMORTEM.md](05_HUMAN_REVIEW_TRANSITION_POSTMORTEM.md) 与 `qa/transition_boundaries/`。**不重渲、不改已发布成片；正式自审仍UNRESOLVED，不记为HUMAN_ACCEPTED。**

## 先看成品

- [25s 16:9 · 1920×1080 · 30fps](deliverables/LUMA_E4A_25s_16x9_1920x1080_30fps.mp4) — 23.9MB，750帧，H.264 yuv420p/bt709，AAC 48k stereo，−15.0 LUFS / TP−1.0
- [15s 9:16 · 1080×1920 · 30fps](deliverables/LUMA_E4A_15s_9x16_1080x1920_30fps.mp4) — 15.7MB，450帧，同规格，−15.2 LUFS / TP−1.3
- [25s 中文字幕 SRT](deliverables/LUMA_E4A_25s_16x9_zh.srt) · [15s 中文字幕 SRT](deliverables/LUMA_E4A_15s_9x16_zh.srt)
- [16:9 poster](deliverables/poster_16x9.jpg) · [9:16 poster](deliverables/poster_9x16.jpg)
- [终版横屏接触表](qa/final/contact_h.jpg) · [终版竖屏接触表](qa/final/contact_v.jpg)

## 这次做了什么

**路线：原创程序化 3D 产品电影**（不是 stock 混剪/不是大字卡片/不是 AI 图片视频）。自建 Three.js 可折叠 LUMA 灯体（同一几何贯穿全部镜头）、灯光/相机/粒子动画、宋体+英文小字排版、原创 numpy score+SFX+TTS；逐帧 WebGL 渲染→FFmpeg 编码/混音/QA。
**实质新路线依据、历史 EXP-01/02 工作流与失败复盘：** [00_ROUTE_AND_EXPLORATION.md](00_ROUTE_AND_EXPLORATION.md)
**创意、逐秒分镜、文案、旁白/SRT时间：** [01_STORYBOARD_AND_SCRIPT.md](01_STORYBOARD_AND_SCRIPT.md)
**实际流程、失败与修复、耗时/成本：** [02_PRODUCTION_LOG.md](02_PRODUCTION_LOG.md)
**技术QA、事实边界、八维自评与正式 UNRESOLVED：** [03_QA_AND_SELF_REVIEW.md](03_QA_AND_SELF_REVIEW.md)
**8问答案、已验证经验/假设、下一轮：** [04_LEARNINGS_AND_NEXT_ROUND.md](04_LEARNINGS_AND_NEXT_ROUND.md)

## 证据 / 可复现

- `production/scene.html` — 3D场景+排版时间线（`window.renderAt(t)`，`?format=h|v`）
- `production/render_final.cjs` — Playwright逐帧截图→ffmpeg（`--bench`可测速）
- `production/build_audio.py` — 原创score/SFX/ducking/混音（TTS源在`audio_src/`）
- `production/build_srt.py` — 实测语音时点生成SRT
- `audio_src/voice_*_timeline.json` — 每句语音的实测onset/end（字幕依据）
- `qa/final/ffprobe_*.json`, `decode_*.txt`(0B), `ebur128_*.txt`, `blackdetect_*.txt`, `freezedetect_*.txt`, `checksums.sha256`
- `qa/render_h.log`（257.4s/750帧），`qa/render_v_v2.log`（173.5s/450帧，文字修正后）
- `qa/provenance.json` — 步骤/actor/H-X-U/是否计产品能力的ledger（全部 false）
- `qa/qa_summary.json` — 机器摘要（规格/QA/自评/缺口）

## 关键边界（必须先读）

1. **不是 MAICut 产品原生能力**：本轮没有用MAICut产品API/UI生成素材/成片；按F-02应归类 **H1 Harness integration demo**，不计L1–L4。
2. **正式质量判定是 UNRESOLVED**：作者自审不是独立评分；没有6–8人盲评、没有人耳听评。暂评2.80/4只能当草稿，**不可写为PASS或“用户喜欢”**。
3. **不发布、不改main、不改产品代码、不采购**：本轮严格遵守；TTS是外部免费服务、Three/FFmpeg/Pillow/numpy等是本地开源工具。
4. 图像生成 `generate_image` 失败（未配置Google key）；Pollinations Sana 测试图质量不合格/带水印，未用于成片。没有付费绕过。
5. 所有实际成本=US$0；到QA完成墙钟28m19s（报告/交接另计）；渲染合计约431s。
6. 下一步优先：独立盲评+人耳听评+ChatGPT审查；本次不自动扩大/启动下一轮。
