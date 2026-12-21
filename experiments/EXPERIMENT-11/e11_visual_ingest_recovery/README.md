# E11 · Visual Intelligence & Product Ingest Recovery

**SELF_REVIEW_PASS（Harness 内部）** · `experiment-11-visual-intelligence-ingest-recovery-20261221`

- [E11 主报告](E11_REPORT.md)
- 视觉语义实测：[E11_vision_summary.json](qa/E11_vision_summary.json) · [CLIP](qa/E11_clip_zeroshot.json) · [SmolVLM2-500M](qa/E11_smolvlm_500m.json) · [moondream2 失败](qa/E11_moondream_result.json) · [modlens 幻觉](qa/E11_modlens_result.json)
- Ingest 修复：[E11_ingest_fix_result.json](qa/E11_ingest_fix_result.json)；代码 `src/ingest/timeline-preserve.ts` + `src/ingest/preserve-tail.test.ts`；`src/server/store.ts` 的 speechSegments
- [E11 vision reference labels](evidence/E11_vision_reference.json)（作者分镜记录，不是独立人工标注）

## 结论（诚实版）

- 四条视觉路线跑通但都不可靠：CLIP 主体 4/6（折叠台灯 2/6 都误判为耳机盒）、场景 4/6、景别 3/6；SmolVLM2-500M 0/6 认出灯（5/6 只说 “LUMA”）、SmolVLM2-256M 中文乱码、moondream2 把灯叫“exercise wheel”且每次 321–382s、外部 modlens 幻觉出“一加/ONEPLUS 耳机充电盒”。多帧提示下 SmolVLM 曾说出 “green lamp...”。
- Ingest 修复候选：`preserveFullDuration` 把 E10 真实 25s ingest 文档从 583→750 帧（19.433→25.000s），补 lead 13f + tail 154f，字幕数不变；`listDocs` 增加 speechSegments，`shots` 不再等于 ASR 句数。全量 vitest 529 passed，tsc 通过。需 `MAICUT_INGEST_TAIL_FIX=1` 启用，未合并 main。
- E10 Round15 已发布验证（20733ffd）；E11 本轮为新的隔离候选。
