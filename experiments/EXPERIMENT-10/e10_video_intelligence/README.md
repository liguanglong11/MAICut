# EXPERIMENT-10 · Video Intelligence & Evaluation Foundation

**状态 SELF_REVIEW_PASS（Harness 内部）** · 分支 `experiment-10-video-intelligence-foundation-20261221`

- [E10 主报告（含最终 13 问与证据分层）](E10_REPORT.md)
- [合成真值基准 12 条](qa/E10_synthetic_manifest.json) · [路线扫描](qa/E10_route_scan.json) · [R8 调参](qa/E10_route8_tuning.json) · [R9 融合](qa/E10_fusion2_results.json)
- [E09 真实标签外部验证](qa/E10_external_validation.json) · [运镜标定](qa/E10_motion_calibration.json)
- [结构化记录](qa/E10_intel_records.json) · [音画时间轴](qa/E10_av_timeline.json) · [深度构图](qa/E10_depth_composition.json)
- [评价器校准](qa/E10_evaluator_calibration.json) · [留出集](qa/E10_evaluator_holdout.json) · [Critic 闭环](qa/E10_critic_loop.json)
- [SUP 拍摄指导](research/E10_SUP_SHOOTING_GUIDE.md)

## 关键数字

- R8 比值路线在 E09 的 8 条真实标签上 **F1 .821（±0.7s）/ .809（±0.35s）**；旧基线 .682 / .517；E04 25s 广告 .286 → **.909**。
- 合成集（精确真值，dev/test 分离）上所有路线 test F1 均 ≤ .68；**没有一条达到可靠**。
- 运镜标定：静止 ✓、平移 −6.34%/s（理论 −6.25）✓、缩放方向 ✓ 幅度低估 2.4×。
- 音画时间轴：E04 7 镜/7 句、**片尾丢失 5.567s 复现**；E02 小红书 14 镜/22 句/作者 8 镜，三者不等。
- 评价器：v1 0/7 → v3 7/7（同一批样本，非独立）；留出集缺陷召回 **5/6**，漏底部越界文字，冻结判据有歧义。
- Critic：min_gap=0.6 使真实 F1 .821→.886、FP 13→7，副作用合成 test −0.017。

## 阻塞

- 视觉语义/主体/景别分类：**BLOCKED_BY_EXTERNAL_DEPENDENCY**（外部 VLM 超时；本机无 CLIP/VLM 缓存）。
- 真实 SUP 素材：**BLOCKED_BY_HUMAN_DECISION**（已给拍摄指导）。
- 人类盲评/专业评审/受众/商业数据：均未获得。
