# EXPERIMENT-12 · Video Understanding & Director Intelligence

**SELF_REVIEW_PASS（Harness 内部）** · `experiment-12-video-understanding-director-intelligence-20261221`

- [E12 主报告（能力矩阵 + 14 问）](E12_REPORT.md)
- [CLIP 摄影标签实测](qa/E12_cinematography_clip.json) · [示例分层分析](qa/E12_example_analysis.json) · [修改实验](qa/E12_revision_experiments.json)
- [专业工作流转化](research/E12_PRO_WORKFLOW.md)
- 修改后视频：`deliverables/E12_fix_too_dark_6s.mp4` · `E12_fix_audio_dropout_6s.mp4` · `E12_fix_letterbox_6s.mp4`

## 核心数字

- CLIP 零样本摄影标签：15 镜景别 **33.3%**、镜头目的 **33.3%**（多数判 medium shot）→ 不可靠，淘汰为主路线。
- 3 个客观缺陷修订：过暗 / 音频掉线 / 信箱黑边 → 修改后对应标记**全部清除，无新标记**（E08 C→C2 亮度修订另计 +15%）。
- 继承 E11 的 Ingest 修复候选（583→750 帧）；静音/无口播仍 NO_SPEECH 未修；视觉镜头未入 Document。
- 无人类盲评/专业审美/真实受众数据。
