# E14 · Video Intelligence Integration & Validation

**SELF_REVIEW_PASS（Harness 内部）** · `experiment-14-video-intelligence-integration-20261221`

- [E14 主报告](E14_REPORT.md) · [E2E 汇总](qa/E14_e2e_summary.json)
- [示例端到端证据](evidence/e2e/)：ingest_*.json、doc_*.json、docs_list_final.json、fail1 失败记录

## 关键结果
- 5 类视频 HTTP `/api/ingest/video` 全 201；时长 25/6/2.5/6/6 全保留；shots 7/4/2/4/4 写入 `Document.structure.shots` 并读回。
- `/api/docs` `shots`/`speechSegments` 分离正确（7/7，4/0，2/0，4/0，4/0）。
- 全量 535 tests / 2 skipped；tsc 无错。
- 修复 2 个 E14 集成 bug：tail-fix 的 const doc 赋值（500）、无音轨前置 NO_AUDIO 闸；保留 fail1 证据。
- 未集成：Scene（仅 E13 小样本）、缺陷修复 HTTP 闭环；env 开关未默认。
