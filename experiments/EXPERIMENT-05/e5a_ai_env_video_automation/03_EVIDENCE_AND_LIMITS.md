# 03 · 证据索引、自审边界与失败记录

## 1. 主要证据（均在`evidence/`或`qa/`）

| 主张 | 可追溯证据 |
|---|---|
| Seedream5.5生成两张2048×1152空环境 | `a_env_seedream_studio.png`（SHA-256 `cf72e285…`）、`a_env_seedream_space.png`（`0b716c7a…`）、`a_env_meta.json`、`a_env_*_url.txt`；生成URL为真实原图 |
| 原LUMA无变形 | `evidence/constraints/luma_open.glb` 与原E04 SHA `64b2609b…`；`qa/agent_run_summary.json.checks.product_glb_sha256` |
| B透明层/窗光/shadow catcher | `b_luma_window_matte_1600x900.png` RGBA；`b_fusion_seedream_luma.png`；`qa_b_env_matte.log`（38.6s） |
| 转台确实在动 | `c_env_rot_frames/frame_001..024.png`；raw frame1-12 MAE0.626；`C_env_rot_1s.mp4`；`C_env_rot_contact.jpg`；`qa_c_env_rotation.log` |
| 2.5D环境深/推镜 | `a_env_studio_depth.png/npy`、`a_env_space_depth.png/npy`、`a_space_2p5d_frames/`、`A_space_2p5d_push_2p5s.mp4`、`a_space_2p5d_contact.jpg`；`qa_a_env_depth.log`；`qa/a_2p5d_timing.log` |
| 四场景/总览 | `deliverables/scene1...mp4`…`scene4...mp4`；`EXPERIMENT-05_four_scene_reel_approx12s.mp4`；`reel_contact.jpg`；`qa/agent_run_summary.json` |
| Agent装配/QA/唯一哈希 | `production/run_e5_agent.py`、`build_scene_clips.py`；`qa/agent_run_summary.json`；`qa/hashes_before_agent_run.sha256`与`after`一致；`qa/agent_failure_recovery_test.json` |
| 镜头计划 | `qa/shot_script.json`；`production/shot_planner.py` |
| 自动化边界/版本 | `pipeline_spec.json`；`production/`全部脚本；E04 source hashes/报告 |

`qa/key_hashes.sha256` 列出关键产物。`deliverables/checksums.sha256`（交付目录）另行生成。

## 2. Harness自审（formal status: UNRESOLVED）

**我做对/有证据的部分**：
- Seedream图像与Depth/Blender/ffmpeg输出都真实保存、实际看/测；时长帧数decode/black可机检；
- 几何保真与“看起来像”分开：B/C的产品像素来自原GLB的3D层，不使用AI全图重绘；并保留AI全图/Seedance历史的几何失败；
- 没有把缺API Key、网络超时、用户关闭窗口写成模型结论；没有付费；没有改main/产品架构。

**未解决/限制（不能掩盖）**：
1. 视觉质量只有Harness主观判断；没有盲评/专业摄影评审/用户测试；不能宣称商业可用。
2. B的窗光方向/尺度和阴影层，是Agent手选、单独打光/合成，**不是从AI背景自动提取**；
3. 4场景中的S2/S3是2.5D/MyBuild截图animatic，不是高保真商业成片；
4. AI视频本轮未新增；过去Seedance只证明“摄影感/连续性有希望”而非几何锁定；
5. 未生成HDRI/完整环境光；未做多视角一致性；未做真实反射/遮挡/景深匹配；
6. 自动化只覆盖“已写生成的资产→clips→QA”；不是自主工具规划/自动审美修正；
7. 两次重建哈希一致是同一本机固定输入结果，不是跨机器/模型/版本验证；
8. 未做连续内容（台词/品牌/音乐）和真实商业发布；这是内部技术样片；
9. 外部文献/新模型只是线索，未验证；网络/GPU/认证限制限制复现。

## 3. 失败与原因的归类

| 失败/负结果 | 性质 | 原因/不夸大 |
|---|---|---|
| E04 AI全图重绘/Seedance几何漂移 | 真正的产品保真失败 | 像素生成模型没有零件级几何约束；不是视觉难看 |
| E04真实照片+透明3D（简易2D合成） | 视觉失败 | 尺度/光向/遮挡/阴影没有匹配 |
| E04 ControlNet-depth | 部分可行但不足 | depth只给表面距离，不锁四件链/关节 |
| E04 DepthAnything→2.5D | 结构不足 | 单面深度，看不到背面/细节 |
| E04 SD1.5 env | 负样本 | 4步/小模型；不能外推为SD全无能力 |
| 本轮Google图工具 | 工具缺配置 | 没有Google API Key；没执行，非质量判断 |
| 本轮HF curl | 网络不可达 | http000超时；不是模型判断 |
| 本轮AI视频 | 未测/历史有限 | 用户关闭Doubao窗口后未重开；不把未测当失败 |
| 本轮2.5D商业空间 | 有拉伸 | 单目深度+2D warp，不是真3D视差/多视角 |
| 本轮C转台首版静止 | 脚本bug已修 | 根为QUATERNION；改XYZ后重渲且证实frame diff>0 |
| 本轮reel章节卡顺序 | 装配bug已修 | 列表顺序错；重排后14.708s仍正常 |

## 4. 下一步优先级（建议，不授权开发）

**P0（下一轮直接做）**
- **B2：自动光照/相机匹配**。从AI背景估计主光方向/FOV/地面接触，用原GLB自动生成3D层（shadow catcher）；评分用我们已有版本当baseline。验证是否能稳定、可重复，不同2–3张环境。
- **C2：运动环境与对象相符**。用可用的camera-control/4D模型（候选见01），或Blender生成的**AI背景的多层2.5D**，让背景/产品共享相机运动；先小范围、明确几何QA。
- **E2：Agent编排器**：typed tools + planner + validator + state/retry；把本轮写死脚本升格为可用工具调用（不是重造产品）。

**P1**
- 用原GLB/真实灯光做多视角一致的HDRI或光照probe；产品detail shots光学（DOF/微距）；
- 质量评价：结构哈希/关节/轮廓+盲评/专业评审；不同模型3 seed重复/成本。
- 真实视频素材+原3D融合；真实商业场景1–4，一条完整15–30s带声音样片。

**P2/DEFER**
- 4D/3DGS/NeRF/世界模型自研；本地大视频模型；
- 完整Agent平台/工具商店（先做小代理，不先造平台）。

## 5. 边界

不发布、无付费、不改MAICut main、不改产品架构；不将本实验的Python脚本当稳定产品依赖；未Human验证/盲评。E04正式自审仍UNRESOLVED，本报告不自行改其历史。
