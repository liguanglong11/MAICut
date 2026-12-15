# VAL-04 — D-04-R1 scope 文字核对（A-R，2026-12-15）

**本文件是 scope-only 文档核对，不是对新静态基线的重跑。**

- 授权/依据：CANDIDATE-02 `1f6fa3…b12a`，Human Acceptance Record `15b51b…4293`；D-04-R1 原文见 HDR §9.4；原 Batch A `VAL-04` 静态结果 **PASS**（`P0.5-04-G1-BATCH-A-VALIDATION-REPORT.md`，SHA `e81418…b97f`）。
- 本轮没有执行 `src/schema/document.ts` 的 count 检查/测试或渲染；没有重复运行原 VAL-04 静态基线；没有修改 D-04-R1。

## 核对

| 核对项 | 结论 |
|---|---|
| 当前 G1 验收范围 | Stage1 **内部本地版**、本地渲染；Stage2 内部云端 / Stage3 外部 SaaS 为未来独立 Gate（CANDIDATE-02 §1、§2、§11；HDR §9.1/9.4） |
| 核心渲染技术 | Remotion + FFmpeg + Card2 + 字幕/转场；不换引擎；保留当前静态基线（原 Batch A PASS） |
| 本地渲染 | 本地部署默认仍是本地渲染 |
| 云能力 | 云渲染/完整云端网页版仅研究/规划；不批准 Worker、Provider、真实数据、费用、云部署或生产；研究≠实施 |
| D-04-R1 决策 | 原文未修改；D-04-R1 仍是正式决策 |
| 历史 PASS | 原 Batch A VAL-04 PASS 保留；不重判、不重跑 |

**A-R 结果：VAL-04 = PASS（仅指本轮 scope 文字核对通过；历史静态 PASS 原样保留）。** 不因 A-R 生成新的云能力/实施授权。
