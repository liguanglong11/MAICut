# EXPERIMENT-04 · E4-A — Visual Technology Lab

**任务：让 LUMA 的产品视频摆脱程序化 3D 感？**
**性质：Harness-only 视觉技术探索（H1）。不是 MAICut 产品原生能力，也不是产品集成。未发布、未改产品代码/main、未付费。**


> **ERRATUM，以 Round21-05 为准**：Round21-04 的 publication 虽然174/174 verified，但因根 `.gitignore *.mp4` 又静默漏掉主片和两个 clips。现已 force-add 三件 MP4、加 lab 内 `.gitignore` 例外、写 [qa/ERRATUM_ROUND21-04.md](qa/ERRATUM_ROUND21-04.md)，并建完整 **MAICut-20261221-05**。Round21-04 只保留历史，请以下载21-05为准。


> **2026-12-21 02:49 CUA 更正/豆包补充**：Human 提醒后重试，**CUA 实际可用**；Safari 登录 HF 后 Restyle 取得 GPU 仍在推理阶段报“错误”（无输出）。CUA 在 **Doubao.app → AI创作→视频 → Seedance2.0Mini → 10s/720p** 成功生成并下载新片段：`deliverables/clips/03_direct_ai_Doubao_Seedance20Mini_unfold.mp4`（1280×720/24fps/241f/10.08s）。**四段臂仍未保住**；主片40.47s未重剪，此clip作为补充。详见 [05_CUA_DOUBAO_ADDENDUM.md](05_CUA_DOUBAO_ADDENDUM.md)。

## 先看成品

- **[多技术路线实验片 · 40.47s · 1920×1080 · 30fps](deliverables/LUMA_E4A_VisualTechnologyLab_40s_1920x1080_30fps.mp4)**
  H.264 yuv420p/tv/bt709，AAC 48k stereo 192k，40.4667s / 1214帧，−20.1 LUFS，TP −9.2，6.2MB。内容包含：同一 3D 起点、3D baseline、**实际成功的直接 AI 片段（LTX 2.5）**、同起点/末帧对照、额度失败卡、其他路线未完成卡、价值结论。
- [3D baseline 实际片段 · 4.04s](deliverables/clips/01_3D_baseline_unfold.mp4) — 1920×1080 24fps，97帧，Three.js；同一折叠态参考相机 → 展开 → 暖光。
- [Direct AI · Doubao Seedance 2.0 Mini · 10.08s (CUA成功补充) · 1280×720](deliverables/clips/03_direct_ai_Doubao_Seedance20Mini_unfold.mp4)
- [Direct AI LTX 2.5 实际片段 · 2.04s](deliverables/clips/02_direct_ai_LTX25_unfold.mp4) — 768×448 24fps，49帧，带AAC；Upsampler匿名免费队列生成。
- [poster](deliverables/poster_visual_tech_lab.jpg) · [终版联系表](deliverables/contact_lab_final.jpg)
- 输入：`evidence/inputs/luma_ref_h_folded.jpg`、`luma_ref_h_open.jpg`（同款 E4-A 3D LUMA，无标题/无 HUD）。

## 结果摘要（先说结论）

- **实际成功**：① 3D baseline 97帧（结构正确、仍然明显CGI）；② 直接 AI（产品参考图→Upsampler LTX 2.5）得到真实2.04s片段：它会展开并亮灯，光照更像摄影，但**四段折叠臂变两根支杆、铰链消失、罩形/底座漂移**。
- **3D→AI 图像/视频重绘未完成**：Upsampler Image Editor、HF LTX-2.3 ReStyle、HF Qwen-Image-Edit-2511 都因 **免费每日额度/ZeroGPU配额用尽** 被挡；Movoa 匿名免费 clip 被使用后要求登录，我因自动化误判没取回结果。**没有成功的 3D→AI 重绘片段，不能写“已验证”。**
- **其他路线**：Upsampler 本地 Real-ESRGAN 放大跑到 46%（无 GPU，CPU 预计还需约13分钟）未完成；Depth Anything V2 本地视差也未跑完。两者均不算成功。
- **成本：US$0**，没有会员/充值/订阅；免费额度具体见 [03](03_EFFICIENCY_COST_LEDGER.md)。
- **Computer Use**：实际尝试 `cua.getApp('Safari')`，访问审批请求超时、未获权限；按技能规则未重试。**所有网页操作实际由 Playwright 驱动的 Chrome 完成，不是 CUA**（不能计作 CUA 成果）。
- **自审正式结论：UNRESOLVED**（缺独立盲评/人耳听评）；本文只是作者自审。

## 文件索引

- [01_EXPERIMENT_REPORT.md](01_EXPERIMENT_REPORT.md) — 路线设计、同题公平性、实测结果、13问逐条回答
- [02_EVALUATION_AND_LIMITS.md](02_EVALUATION_AND_LIMITS.md) — 分路线9维自评 + Round09 8维补充 + 限制
- [03_EFFICIENCY_COST_LEDGER.md](03_EFFICIENCY_COST_LEDGER.md) — 所有尝试/失败/返工、时间、额度、成本
- [04_LEARNINGS_AND_NEXT.md](04_LEARNINGS_AND_NEXT.md) — 值得沉淀/应淘汰/下一轮
- `evidence/web/` — 页面截图、可见文本、工具 UI/额度证据（filename 见下）
- `evidence/outputs/` — 实际生成/失败 JSON、最终及中间结果（失败件在`failed_attempts/`）
- `production/` — 3D baseline脚本、卡片HTML/render、timeline、audio合成、final assemble
- `qa/qa_summary.json` — 机器可读摘要；`qa/attempt_ledger.json` — 全尝试账本；`deliverables/checksums.sha256` — 交付哈希

## 最关键的边界

1. **没有成功的3D→AI重绘**，不要引用“3D给AI额外价值已验证”；我们只有首帧/构图/身份来自3D的直接AI片段，以及“运动结构没保住”的实据。
2. **CUA 没有完成**；网页操作是 Playwright。CUA capability/permission 事实与尝试在 [01](01_EXPERIMENT_REPORT.md#cua-情况) 与 `evidence/web`。
3. 所有生成均为**虚构 LUMA 的内部研究**；未发布、未商用、未上传到社交平台。
4. 免费额度不是“无限”：今天 Upsampler 用尽、HF ZeroGPU 是负余额、Movoa 匿名clip也被算作已用。
5. 最细的 U/X 记录及自动化的误判/自修正在 [03](03_EFFICIENCY_COST_LEDGER.md)；不要把失败下载示例误当生成结果。
