# E4-A · 几何锁定与 AI 真实感增强（Round 3）

**结论先说：本轮没有找到一条能够同时“显著提升真实感”并严格保留原始 3D 结构的 AI 路线。**

- **SD1.5 + ControlNet-depth**：确实是可运行的本地几何约束样本，能跟住粗轮廓/姿态；但四段链/五关节没有保住，真实感也没有显著提升。
- **Qwen-Image-Edit（官方 Space）**：拿到 GPU 后 `GPU task aborted`，重试遇每日 ZeroGPU 限额；无输出。
- **Doubao 标记改图**：局部灯罩选区 + 材质/光照指令提交后，没有观察到任何结果；无输出，不作成功。
- **Blender Cycles lookdev**：**非 AI**，但在原始 GLB 上只改材质/光/HDRI/相机，几何零漂移；真实感有中等提升——是当前唯一“结构绝对安全”的路线，但还不算摄影级。
- 动态 AI 约束视频本轮 **没有成功产出**；动态仅保留原 3D baseline 作为 ground truth。

## 先看

- [本轮证据短片 · 44.1333s / 1920×1080 / 30fps](deliverables/LUMA_E4A_GeometryLock_Evidence_44s_1920x1080_30fps.mp4)
- [本轮核心图对比 · 3D / ControlNet v1 / v2](deliverables/comparisons/compare_3d_sd15_v1_v2.jpg)
- [折叠 / 侧面 ControlNet 对照](deliverables/comparisons/compare_3d_folded_vs_cn_folded.jpg) · [side](deliverables/comparisons/compare_3d_side_vs_cn_side.jpg)
- [Blender lookdev 三视图](deliverables/comparisons/blender_lookdev_three_views.jpg)
- [最终 contact sheet](deliverables/contact_final.jpg)

## 报告与必要数据

1. [01_EXPERIMENT_REPORT.md](01_EXPERIMENT_REPORT.md) — 方法、实际结果、七个必答问题
2. [02_EVALUATION_AND_LIMITS.md](02_EVALUATION_AND_LIMITS.md) — 结构/真实感/可用性分列自审与限制
3. [03_EFFICIENCY_COST_LEDGER.md](03_EFFICIENCY_COST_LEDGER.md) — 实际耗时、失败/额度与成本
4. [04_LEARNINGS_AND_NEXT.md](04_LEARNINGS_AND_NEXT.md) — 可复用结论、瓶颈与下一步
5. [qa/qa_summary.json](qa/qa_summary.json) · [qa/final_probe.json](qa/final_probe.json) · [deliverables/checksums.sha256](deliverables/checksums.sha256)

## 证据目录

- `evidence/inputs/`：原 3D 折叠/展开/侧视输入、原 3D baseline 短片。
- `evidence/constraints/`：真实 3D 深度、法线、归一化 depth 条件图、原 LUMA open/folded GLB。
- `evidence/outputs/`：ControlNet-depth 的 open v1/v2、folded、side；Blender lookdev 三视图；对比图与中间结果。
- `production/`：全部可运行脚本（3D 约束渲染、depth pass、SD1.5 ControlNet、Blender、卡片/合成）。
- `deliverables/`：主片、选用 clips、对照图、contact、probe、checksums。

## 边界

**Harness-only H1 · 非 MAICut 产品原生 · LUMA 为虚构产品 · 不发布 · 未付费/订阅 · 未改 main。**
正式自审仍为 UNRESOLVED；分数为 Harness 自审，没有盲测/人评。所有本地 AI 结果单次生成，未做重复性验证；512×288 不是量产质量。
