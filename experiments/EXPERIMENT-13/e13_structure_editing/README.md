# E13 · Video Structure Intelligence & Editing Foundation

**SELF_REVIEW_PASS（Harness 内部）** · `experiment-13-video-structure-editing-foundation-20261221`

- [E13 主报告](E13_REPORT.md)
- [场景 CLIP 相似度小实验](qa/E13_scene_clip_similarity.json)
- 代码候选：`src/schema/document.ts` 的 optional `structure`；`src/ingest/silent-video.ts` + `src/ingest/video.ts`（`MAICUT_INGEST_SILENT_FALLBACK=1`）
- 测试：`src/schema/structure.test.ts`, `src/ingest/silent-video.test.ts` + 全量 533 passed

## 核心结论（诚实）

- Shot：沿用 E10 最佳 R8（真实 F1 .821/.809）；E13 未新造检测器。
- Scene：仅一个 8-keyframe CLIP embedding 小实验（同场景 0.712–0.976 vs 跨场景 0.426–0.692）→ 阈值可能可分，但样本太小，**不能称场景切分能力**。
- 产品候选：新增 `Document.structure`（shots/scenes + 时间/方法/置信度）通过 schema 测试；静音/无口播的 `buildSilentVideoDocument` 回退（一条 broll 覆盖全片、无字幕）通过单测，**仅在 env 开关下**，未端到端生产验证。
- Motion 主体 vs 摄影机、 多模态时间轴产品内落地：**未完成**（沿用 E10/E11 的证据与设计）。
