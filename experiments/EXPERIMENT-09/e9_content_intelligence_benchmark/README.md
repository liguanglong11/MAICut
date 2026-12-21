# EXPERIMENT-09 · Content Intelligence Benchmark & Evaluation

**SELF_REVIEW_PASS（Harness内部）** · `experiment-09-content-intelligence-benchmark-20261221`

- [E09 主报告（含12问与限制）](E09_REPORT.md)
- [26条基准/逐条结果](qa/E09_corpus.json)
- [泛化micro/macro](qa/E09_generalization_summary.json)
- [独立外部视觉模型盲读（单次）](qa/E09_external_vision_review.json)
- [SUP真实素材阻塞与需求](research/E09_SUP_MATERIAL_REQUEST.md)

## 关键数字

- **26条**（9条E03真实第三方抖音 + 17条自有实验成片）；9类、5画幅、2帧率、23有声/3无声、2.5–210.47s。
- **8条有标签hold-out**：P .676 / R .793 / **F1 .730**，macro-F1 .682；E04 25s FL .286、E04 15s .667、E06 S1 .75/S2 .50/S3 .667/S4 .80、E07B .909、E02XHS .875。
- 阈值冻结（E08 .075）；E02抖音只作dev；未在test调参。但家族重叠、标签来自制作记录非独立人工复核→不能称泛化通过。
- 外部视觉模型匿名接触表单次：C2 5/5>B4>A3；不能听音频/未校准/身份不明→与Harness自评不同，保留分歧。
- 真实SUP业务：缺授权现场素材/数据→BLOCKED_BY_HUMAN_DECISION；不得用E02 Pexels示意当真实经营记录。
