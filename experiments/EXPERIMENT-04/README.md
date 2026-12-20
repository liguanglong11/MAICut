# EXPERIMENT-04 — 跨场景视频生产能力挑战方案设计

**状态：Assessment / Experiment Design 完成稿；未执行、未制作视频、未购买、未改产品代码或 main。**
本目录提供给 ChatGPT 独立审查、再由 Human 决定是否授权正式执行。

> **2026-12-20 F-01/F-02 修订**：本目录已是 Round08 审查后的修订版（历史 commit 保留）。改：评分判定互斥树（03 §3）、产品/Harness/External执行边界与最小后续路径（05/07）；新增 [10 审查解决记录](10_REVIEW_RESOLUTION_F01_F02.md)、[评分边界测试](research/scoring_boundary_results.md)、[产品当前能力清单](research/maicut_product_capability_inventory_20261220.md)。**现有产品不能产品原生完成任何 E4 场景，D-0 FAIL，P0/P1/P2仍不授权。**

> **2026-12-21 E4-A Harness-only execution**：Human 另行授权实际制作（D-20261221-01）。已按新路线（原创程序化 3D 产品电影）产出 25s 16:9 + 15s 9:16 两个实际成片、SRT、poster、QA/自审。**不是 MAICut 产品原生能力（H1）；正式自审=UNRESOLVED（缺独立人耳/盲评，不自评PASS）；未发布/未改main/产品代码；付费US$0。** 执行包见 [e4a_execution/README.md](e4a_execution/README.md)。

## 先读

1. [00_EXPERIMENT_04_PLAN.md](00_EXPERIMENT_04_PLAN.md) — 总体方案/阶段/能证明什么一页
2. [02_SCENARIO_BRIEFS.md](02_SCENARIO_BRIEFS.md) — 五份完整任务书
3. [03_EVALUATION_RUBRIC.md](03_EVALUATION_RUBRIC.md) — 评分与门禁

## 完整目录

| 文件 | 内容 |
|---|---|
| [00_EXPERIMENT_04_PLAN.md](00_EXPERIMENT_04_PLAN.md) | 跨场景挑战总体方案、5场景/三阶段、决策摘要 |
| [01_SCENARIO_SELECTION.md](01_SCENARIO_SELECTION.md) | 选场理由、未选旅行/生活方式的理由、覆盖矩阵 |
| [02_SCENARIO_BRIEFS.md](02_SCENARIO_BRIEFS.md) | E4-A产品广告/E4-B门店/E4-C个人IP/E4-D科普/E4-E故事完整任务书 |
| [03_EVALUATION_RUBRIC.md](03_EVALUATION_RUBRIC.md) | 8维0–4锚点、权重、硬门禁、技术测量、盲评/仲裁 |
| [04_TOOL_TECH_ROUTE_RESEARCH.md](04_TOOL_TECH_ROUTE_RESEARCH.md) | 2026-12工具与技术路线研究、路线R0–R4、未解决未知 |
| [05_CAPABILITY_ATTRIBUTION.md](05_CAPABILITY_ATTRIBUTION.md) | L0–L4证据等级、provenance ledger、MAICut/外部/Harness区分 |
| [06_BUDGET_TIME_RISK.md](06_BUDGET_TIME_RISK.md) | 分层预算上限、成本公式、耗时、风险与停止条件 |
| [07_EXECUTION_ORDER_AND_NEXT_AUTH.md](07_EXECUTION_ORDER_AND_NEXT_AUTH.md) | 推荐顺序、P0/P1/P2、下一阶段与授权边界 |
| [08_WHAT_IT_CAN_AND_CANNOT_PROVE.md](08_WHAT_IT_CAN_AND_CANNOT_PROVE.md) | 完成挑战后能/不能证明哪些能力 |
| [09_VALIDITY_AND_ANTI_GAMING.md](09_VALIDITY_AND_ANTI_GAMING.md) | 预注册、盲评、反挑选、反归因夸大、效度威胁 |
| [10_REVIEW_RESOLUTION_F01_F02.md](10_REVIEW_RESOLUTION_F01_F02.md) | Round08审查F-01/F-02解决证据、边界测试、责任矩阵索引、最小路径 |
| [research/tool_landscape_20261220.csv](research/tool_landscape_20261220.csv) | 工具/价格/路线/限制/来源key（35行） |
| [research/sources_20261220.md](research/sources_20261220.md) | 来源URL、访问方式、证据限制 |
| [research/scoring_boundary_tests.py](research/scoring_boundary_tests.py) + [results](research/scoring_boundary_results.md) | F-01 决策规则可复跑全枚举/边界测试 |
| [research/maicut_product_capability_inventory_20261220.md](research/maicut_product_capability_inventory_20261220.md) | F-02 产品实际执行能力（代码/文档行号证据）与缺口 |

## 边界重申

- 本轮只设计/评估，**不自动启动任何执行**；没有调用付费API、没有制作/发布。
- 不修改 main、不修改 MAICut 产品代码。
- 所有品牌/人物/门店/产品/故事为虚构练习；未经授权不投放、不冒充真实。
- 未验证的能力不能写成已验证；P0/P1/P2 各需 Human 另行授权。
- 任何成功只能按 [08](08_WHAT_IT_CAN_AND_CANNOT_PROVE.md) 的范围表述，不能宣称平台传播、转化、通用自主或自我进化。

> **2026-12-21 E4-A Visual Technology Lab（Harness-only H1）**：已按新任务做 40.47s 多技术路线实验片（3D baseline + 实际 Upsampler LTX2.5 直接AI），并记录 3D→AI重绘/视频的免费GPU额度失败、CUA审批超时(网页实际Playwright)、成本$0。**不是产品原生能力；3D→AI未验证；正式自审UNRESOLVED。** 见 [e4a_visual_lab/README.md](e4a_visual_lab/README.md)。
