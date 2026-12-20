# E4-A · 结构约束下的真实感提升（Round 2）

**一句话：先把 3D 关键帧重绘成真实摄影，再把「折叠首帧 + 展开末帧」两张图一起交给 Seedance 2.0 Mini。**  
真实感明显提高，首尾也能贴合重绘输入；但 Seedream 在重绘时已经改了部分硬件结构（尤其黄铜关节/底座铜环），所以视频仍是“重绘版 LUMA”，不是严格保真的原 3D 结构。

## 先看

- **主实验片（41.27s / 1920×1080 / 30fps）**  
  [`deliverables/LUMA_E4A_StructureConstrainedRealism_41s_1920x1080_30fps.mp4`](deliverables/LUMA_E4A_StructureConstrainedRealism_41s_1920x1080_30fps.mp4)
- 本轮最重要新证据（真实视频）  
  [`deliverables/clips/04_Seedance20Mini_two_keyframes_unfold_10s.mp4`](deliverables/clips/04_Seedance20Mini_two_keyframes_unfold_10s.mp4)  
  1280×720 · 24fps · 241帧 · 10.08s · H.264+AAC · 905,064B
- 两张重绘关键帧（2048×1152）  
  [`02_Seedream55_folded_redraw.png`](deliverables/clips/02_Seedream55_folded_redraw.png) · [`03_Seedream55_open_redraw.png`](deliverables/clips/03_Seedream55_open_redraw.png)
- 3D ground truth（4段链 / 5关节）  
  [`01_3D_baseline_unfold_4s.mp4`](deliverables/clips/01_3D_baseline_unfold_4s.mp4)
- 关键对比图  
  [`contact_final.jpg`](deliverables/contact_final.jpg) · [`compare_seedream55_open_vs_3d.jpg`](deliverables/compare_seedream55_open_vs_3d.jpg) · [`compare_seedance2key_endpoints.png`](deliverables/compare_seedance2key_endpoints.png)

## 报告

1. [01_EXPERIMENT_REPORT.md](01_EXPERIMENT_REPORT.md) — 方法、结果、7个必答问题
2. [02_EVALUATION_AND_LIMITS.md](02_EVALUATION_AND_LIMITS.md) — 十维自审（真实感与结构分列）、限制
3. [03_EFFICIENCY_COST_LEDGER.md](03_EFFICIENCY_COST_LEDGER.md) — 时间、失败/额度、成本
4. [04_LEARNINGS_AND_NEXT.md](04_LEARNINGS_AND_NEXT.md) — 复用经验、失败原因、下一步
5. [qa/qa_summary.json](qa/qa_summary.json) · [qa/final_probe.json](qa/final_probe.json) · [qa/final_contact.jpg](qa/final_contact.jpg)

## 事实边界

- **Harness-only H1**：外部工具（Doubao App / Seedream 5.5 / Seedance 2.0 Mini、Hugging Face Space 等）是 Harness 独立操作；**不是 MAICut 产品原生能力**。
- LUMA 是**虚构产品**；视频不是可发布商业广告。
- 没有付费、充值、订阅；没有发布视频；没有改 main、产品代码或旧实验文件。
- 正式自审仍为 **UNRESOLVED**；没有盲测/人听/人评，不把 Harness 自评当正式验收。
- 本轮唯一可用的“约束视频”样本只成功生成 **1 次**（消耗豆包每日免费额度 1 次）；不能宣称稳定可重复。
