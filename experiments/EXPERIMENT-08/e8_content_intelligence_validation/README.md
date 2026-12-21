# EXPERIMENT-08 · Content Intelligence Validation

**状态 SELF_REVIEW_PASS（Harness内部）** · 分支 `experiment-08-content-intelligence-validation-20261221`

- [E08 主报告与最终问题](E08_REPORT.md)
- 新本地视频理解实测：[qa/E08_video_understanding.json](qa/E08_video_understanding.json)
- Critic修订：[qa/E08_critic_revision.json](qa/E08_critic_revision.json)

## 实际新文件

- B1 SUP抖音迁移12s：`deliverables/E08_B1_SUP_Douyin_transfer_12s.mp4`
- B1 SUP小红书迁移15s：`deliverables/E08_B1_SUP_XHS_transfer_15s.mp4`
- B2 商业空间迁移3.5s：`deliverables/E08_B2_Space_transfer_3p5s.mp4`
- C2 亮度修订6s：`deliverables/E08_C2_revised_brighter_6s.mp4`

## 关键读出

- 64×64帧差cut检测在E02抖音上内切点**8/8、0假阳性**（±0.7s容差；同一样本调参，有过拟合风险）。
- 真实时长33.8s、亮度.194、saturation.089、−15.3LUFS；关键帧已抽。
- E07 C平均亮度57.275→E08 C2 65.852（+15.0%），规格/解码不变。
- **B1/B2是既有示意/AI生成素材的再编辑，不是新拍摄真实业务记录。**
- 仍无盲评/专业/受众/业务数据，不能声称方法论或DNA已验证；E07 ABC为前轮成果，E08只做C修订。
