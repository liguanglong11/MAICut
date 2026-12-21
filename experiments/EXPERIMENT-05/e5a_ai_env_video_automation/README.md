# EXPERIMENT-05 · AI环境 × 原3D产品融合 × Agent自动化视频实验

**2026-12-21 · Harness-only R&D · LUMA fictional · 不发布 · 未付费 · 未改main · E04正式自审仍UNRESOLVED**

## 最好的开始

1. **[EXPERIMENT-05 四场景总览片，14.708s，1920×1080/24fps](deliverables/EXPERIMENT-05_four_scene_reel_approx12s.mp4)**（无声内部技术样片）
2. **[最佳静帧：B融合 2048×1152](deliverables/b_fusion_hero_2048x1152.png)** — Seedream空棚 + 原始LUMA 3D透明层（右窗光/Cycles shadow catcher）
3. [四场景 chapter contact sheet](deliverables/reel_contact.jpg)
4. [01 · 综合研究报告（含最终8问）](01_RESEARCH_REPORT.md)
   · [02 · 时间/成本/自动化/QA](02_COST_AUTOMATION_QA.md)
   · [03 · 证据索引/自审/失败](03_EVIDENCE_AND_LIMITS.md)
5. [qa_summary.json](qa/qa_summary.json) · [shot_script.json](qa/shot_script.json) · [agent_run_summary.json](qa/agent_run_summary.json)

## 本轮已实测的路线（不吹大）

| 路线 | 实际结果 |
|---|---|
| **A环境**：Doubao AI创作 Seedream 5.5 生成空镜 | **成功两张 2048×1152**：暗绿棚/胡桃木台面/右侧窗影；现代木结构中庭。原图从生成URL下载，非截屏；界面免费，无付费。 |
| **B融合**：Seedream环境 + 原LUMA GLB透明层 | **本轮最佳**。右窗方向光+Cycles shadow catcher；原mesh不改；`b_fusion_seedream_luma.png` 2048×1152。达到可信的商业静帧观感（主观自审），但尺度/光照匹配是Harness手选，不是自动从背景反推。 |
| **C混合**：3D转台 ±8° + 同一AI静背景 | **成功**1s/24f（输出 scene4 为2s往返循环）。原几何一致、真实帧差；背景静止，拍摄角度小。 |
| **A视频适配**：Depth Anything V2 Small → 2.5D | 单目深度两张（1.7s加载；2.26/2.16s推理），60帧2.5s推镜5.82s。**有拉伸/玻璃失真，只算animatic**，不是真多视角。 |
| **D镜头**：四场景镜头脚本 | `shot_script.json` 实际plan：S1 hero+细节，S2 24mm空间，S3室内，S4转台；是Harness规则脚本，不是通用LLM planner；没有盲评/专业评审。 |
| **E自动化** | 局部管线preflight→assemble→QA；正常31.09s，QA_PASS；失败注入rc2/不毁产物；两次重建5个MP4**hash一致**。**不是**环境生成→选工具→审美的全自主Agent。 |
| **F新线索** | Pixel-to-4D、VerseCrafter、HY-World 2.0、LTX-2.5、Pika H3 Flex等检索到但**未验证**；需要GPU/权重/网络，不夸大。 |

## 可播放场景片（全部1920×1080/24fps，无声）

- [1 产品广告 · 3.0s](deliverables/scene1_product_ad_3s.mp4) — B主图推近+灯罩/臂细节。几何保真原3D；两镜，不是完整商业广告。
- [2 商业空间宣传 · 2.5s](deliverables/scene2_commercial_space_2p5s.mp4) — Seedream中庭 + 2.5D推镜。空间图好，但2.5D边界拉伸，不是3D漫游。
- [3 家具与家居 · 2.0s](deliverables/scene3_furniture_home_mybuild_2s.mp4) — E04 MyBuild Vena室内截图裁剪。有 LUMA，实时CG/灯罩瑕疵，非商业级。
- [4 动态产品展示 · 2.0s](deliverables/scene4_dynamic_product_2s.mp4) — 原3D转台±8°在AI棚背景上，往返循环。几何一致；角度小、背景不随动。

## 核心结论

- **需要保形时，不要用AI重绘产品**。本轮最佳效果是**原GLB 3D层** + **AI背景** + **匹配的右侧光/接触影**：A环境不是用来生成产品，B/C产品像素来自原mesh。
- **真正有希望、值得继续**：Seedream环境+A增强、3D层自动光/相机匹配、3D动画+AI静背景、相机轨迹控制的4D视频（待真机）、以及“证据/QA驱动的Agent编排”。
- **目前不能声称**：会自己完成商业视频全流程、真多视角一致、真实环境光/HDRI、完整商业成片、或经人评/盲评通过。
- **最值得投资**：`原GLB真值 + AI环境 + 自动光/接触影/相机匹配 + 可重跑装配/QA`。不是继续烧更多“漂亮单图”。

## 版本与费用

- Blender 5.3.0 CPU；ffmpeg本地；Depth Anything V2 Small（HF cache）；Seedream 5.5（Doubao App UI，界面显示免费）。
- **实际现金 $0**；没有购买/订阅；本地CPU/时间不是零成本（见02）。Doubao窗口后被用户关闭，A两张已下载；后续本地完成，未再开。
- 没有新增付费AI调用、没有修改MAICut main/产品架构、没有发布。
