# 01 · EXPERIMENT-05 综合研究报告

**日期**：2026-12-21 08:39–09:00（Asia/Shanghai）
**性质**：Harness-only R&D；不是 MAICut 产品原生；不发布商业内容；无付费。
**继承**：EXPERIMENT-04 正式自审仍 **UNRESOLVED**；本报告不改变其结论，也不把 Workbench 发布当验收。

## 0. 一句话结论

**本轮最明显的进步来自“AI环境原图 + 原GLB的3D层”而不是让AI重绘产品：** Seedream 5.5 生成真实感空棚，Blender 用**右侧窗光 + Cycles shadow catcher**渲染原LUMA透明层，再按2048×1152合成；结果 `b_fusion_seedream_luma.png` 达到目前最好的一张产品融合图，**产品像素完全来自原3D网格的渲染、不是AI重绘的产品**。
这一路线已延展为**3D转台+AI静背景**的1–2s视频；但还没有成为完全自动、全动态、带反射/多视角的商业片。
**不能声称“已形成可重复的完整AI自动化商业视频生产流程”；能声称的是：有一个可重跑的局部装配/QA管线 + 一个值得继续的产品保真混合方案。**

## 1. 六条研究主线的实际结果

### A · AI环境生成

**实际做的：**
- 通过 Doubao App「AI 创作」使用页面显示的 **Seedream 5.5**（GUI/CUA，无付费；界面标“免费”），输入空镜prompt，两次实际生成 **2048×1152 PNG** 原图（从AXImage的实际生成URL下载，不是截屏）：
  - `evidence/a_env_seedream_studio.png`：深鼠尾草绿灰泥墙、深胡桃木台面、右侧窗光、无产品/无文字。
  - `evidence/a_env_seedream_space.png`：现代木结构商业中庭、天窗自然光、浅橡木/暖灰石材，无人物。
- 对两张环境跑本地 **Depth Anything V2 Small**（加载1.7s；推理2.26/2.16s，960×540）：`a_env_studio_depth.png` / `a_env_space_depth.png`。
- 用深度做**2.5D推镜**：`production/depth_parallax.py`，60帧/24fps/2.5s、960×540→1920×1080；`evidence/outputs/A_space_2p5d_push_2p5s.mp4`；2.5D 60帧生成5.82s。
- 对比：E04本地SD1.5环境图石墙负样本仍是历史失败；本轮**Google `generate_images`报缺API key，“HF API curl”网络超时(http000)**，没有把这两个失败归因模型能力。

**判断：**
- 静态环境真实感：**Seedream 5.5 两张均好，可作为棚拍/建筑背景底板**；
- 光照方向/材质：**有**；有窗影/天窗/环境氛围，但**不是HDRI或辐射度图**，未估计环境光；
- 空间一致性：**单视角，未验证多视角**；单目深度能分近远，但柱/玻璃边缘在2.5D推镜时拉伸（见`a_space_2p5d_contact.jpg`）；
- 视频适配：**可做短2.5D animatic；还不能当真实3D漫游/自由镜头**。

### B · 3D产品融合（本轮最佳）

**几何来源**：`evidence/constraints/luma_open.glb`，SHA-256 `64b2609b…`（原E04导出；1,247,596B；LUMA 43 mesh）。没有改产品网格；沿用E04删除旧体积光束cone（非灯体）。
**实际工序**：
1. Blender 5.3，从原GLB渲染透明底1600×900（Cycles CPU 24samples，38.6s）；
2. 光照从**右侧窗**来：Key Softbox在x=+3.2（暖）、fill左冷、rim左后、灯罩内暖点；暖点灯随产品根；阴影用 **Cycles shadow catcher** 输出真实接触影；
3. 把透明层与shadow catcher按等比叠到 `a_env_seedream_studio.png`；首版 `evidence/b_fusion_seedream_luma.png`（2048×1152）。
4. 细节插镜来自同一图裁切（`s1_detail_src.png`），不是单独生成的产品图。

**实际结果/判断**：
- 视觉上，墙上的窗光穿过灯罩/臂，台面有环境影，产品亮度/色温与背景方向一致；明显比E04直接用Pexels+椭圆接触影的初版可信。
- **几何分类：原几何完全保留**——产品像素是原3D GLB直接渲染，未经过AI重绘；没有改mesh，只做均匀缩放/镜头成像和2D层合成。
- **未做到**：没有从背景反推HDRI；窗影是AI图；3D灯不属于背景的采光计算；只有2D层合成，没有背景对产品的真实反射/遮挡；镜头/尺度由我们手工选择，**非自动相机匹配**。
- 这不是“AI生成产品”；是“AI环境 + 真实3D产品层”的混合。没有盲评/专业评审，不能声称商业级。

### C · 混合视频生成

**本轮实际路线：**
1. **纯3D**：E04已有原LUMA的3D lookdev与3D baseline unfold（4.04s/97f）可作对照；本轮只重新验证了相机弧线proof（E04 24f）和原LUMA转台。
2. **3D产品动画 + AI静背景（本轮主C）**：在B同一场景内让LUMA根 `Node_0` 绕Z轴 ±8°；24f/960×540/8samples CPU（08:47:42→08:49:41约119s，含setup）→alpha逐帧叠到同一个Seedream棚→ `evidence/outputs/C_env_rot_1s.mp4`（1920×1080/24fps/1.00s）。
   - 修复过：Node_0为QUATERNION，首次 `rotation_euler` 不生效、帧diff=0；改 `rotation_mode='XYZ'`后重渲，原帧1↔12 MAE0.626，合成后0.350，确认真正运动。
   - 结果：产品轮廓/细节/四段链保持（它是同一个3D mesh）；背景是**静止AI图**，转台边缘光方向一致，但无背景动态/真实反射；只有±8°，不是完整多角度巡游。
3. **2.5D动态环境**：Depth Anything→深度视差（见A），实际60f/2.5s；做空镜/空间宣传的animatic可用，建筑边线会拉伸。
4. **AI视频生成 + 3D主体**：本轮**没有再生成新的AI视频**。可用历史：E04 Seedream两关键帧→Seedance 2.0 Mini 10.08s/241f/1280×720，摄影感和连续性有提升但几何被改形（见`../e4a_structural_reality/`），不能作为保真路线。用户将Doubao窗口关闭后未再重开；不将未执行写成失败。
5. 未跑：多参考图视频；真实视频素材+3D+AI视频混合；其他新视频模型。不能声称已验证。

**判断**：**3D动画+AI环境静图**是本轮最有希望且保真的混合路线；真正AI动态仍只有概念证据，缺“逐帧几何约束+自动验证”。

### D · 摄影与镜头设计

- 输出 `qa/shot_script.json`：四个场景的镜头目的、焦段意图、景别、运动、时长、route、保形优先原因。
- 实际执行：S1=hero推近2s+阴影/臂细节1s；S2=24mm空建筑2.5D推镜2.5s；S3=室内2s轻推；S4=±8°转台2s（往返）。
- 限制：这是**Harness写死的规则型shot planner**，不是通用LLM planner；焦段为意图/视觉合成，不是从AI图恢复真实焦距；未实现真正的“自动选择最优镜头”——只是把可行镜头计划落盘并执行。
- 主观结果：S1 hero/细节和S4转台看起来更接近商业产品片；S2/3是实验animatic。**没有盲评/专业摄影评审，不能确认商业表现力。**

### E · Agent自动化

- 代码：`production/run_e5_agent.py`（preflight → assemble → QA → manifest）。
  - preflight：必需图像/脚本/ffmpeg存在 + 原GLB SHA固定校验；
  - assemble：调用 `build_scene_clips.py` 从已保存渲染、图与卡自动重建4场景/总览；
  - QA：ffprobe时长/分辨率/帧数、全片decode、blackdetect、sha；把结果写`qa/agent_run_summary.json`；
  - 错误路径：`E5_TEST_MISSING=1`真实返回rc=2、`BLOCKED_PREFLIGHT_MISSING_INPUT`，不覆盖产物。正常run rc=0、**31.09s QA_PASS**。
- 两次重建（第一次手跑build + agent rebuild）后5个MP4 **SHA完全一致**（`qa/hashes_before_agent_run.sha256` vs `after`）；说明装配/编码在当前本地环境可重复。
- **范围限定**：它自动化的是“已生成素材→镜头/合成/编码/QA”；**不是**从一句需求到env生成→选模型→3D匹配→审美的全自主Agent。上游Seedream是CUA人工式操作，prompt/灯光/构图选择仍由Harness编写；无通用planner/无MCP/server/无重试队列。
- 调用方式：Blender CLI、FFmpeg CLI、Python/Pillow、本地DepthAnything；Doubao是GUI。未使用Remotion、MCP或付费API。

### F · 新技术/开放式探索

**本轮实际新测**：Seedream 5.5（两张空环境）、Depth Anything V2 Small（两图深度+2.5D）；Blender 5.3 CPU和shadow catcher；这已验证为可用。

**本轮检索到但未实际测试的方向（只是线索，不是结论）**（访问2026-12-21）：
- [Pixel-to-4D](https://browse-export.arxiv.org/abs/2601.00678)：camera-controlled image-to-video + dynamic 3D Gaussian。
- [VerseCrafter](https://huggingface.co/TencentARC/VerseCrafter/blob/main/README.md)：camera trajectory + 3D Gaussian object trajectories作为4D控制。
- [HY-World 2.0 报道](https://tech.cnr.cn/techph/20260416/t20260416_527587092.shtml)：world model生成mesh/3DGS/点云，兼容引擎。
- [LTX-2.5 文档](https://docs.ltx.io/open-source-model/getting-started/overview)：open weights、文本/图/视频、同步音频、LoRA/IC-LoRA。
- [Pika H3 Flex](https://pika.art/blog/pika-h3-flex)：多模态reference-to-video的公开说明。
这些模型需要GPU/大权重/下载；本轮回环的网络到HF超时、无付费GPU，不能把它们当已验证能力。**下一步优先试**是能给出“相机/对象轨迹控制”的路线（Pixel-to-4D/VerseCrafter类），而不是继续盲试纯文生视频。

## 2. 四个商业场景验证（真实文件，可播放）

所有都是1920×1080/24fps、无声、内部实验片；详细时长见`qa/agent_run_summary.json`。**不是发布内容。**
| 场景 | 实际文件 | 路线/做法 | 结果/商业可用性 |
|---|---|---|---|
| 1 产品广告 | `deliverables/scene1_product_ad_3s.mp4` 3.0s/72f | B主图2s推近 + 灯罩/臂细节1s | 视觉最有摄影感、几何保真；但只有3s两镜，无配音/品牌/完整叙事，未商业评审 |
| 2 商业空间宣传 | `deliverables/scene2_commercial_space_2p5s.mp4` 2.5s/60f | Seedream现代中庭 + DepthAnything 2.5D推镜 | 环境图很好；2.5D有柱/玻璃拉伸，**不是真多视角/3D漫游**；仅animatic |
| 3 家具与家居 | `deliverables/scene3_furniture_home_mybuild_2s.mp4` 2.0s/48f | E04 MyBuild Vena内景（LUMA已导入）截图裁剪+轻推 | 保持同一GLB轮廓；实时CG质量/灯罩瑕疵仍在，明显不商业级；但覆盖“换环境/比例”的语义场景 |
| 4 动态产品展示 | `deliverables/scene4_dynamic_product_2s.mp4` 2.0s/48f | C转台±8°前向+反向，AI棚静背景 | 几何一致、运动真正发生、可循环；角度小、背景不随动，未达到全多角度商业展示 |
| 总览 | `deliverables/EXPERIMENT-05_four_scene_reel_approx12s.mp4` **14.708s/353f** | intro + 4章 + 4场景 | 可播放内部样片；decode0/black0；章节卡修正后顺序为 before-scene |

## 3. 主观评价（Harness自审；不是盲评、不是评测基准）

1–5分；几何是“源资产+合成路线”的结构判断，不是像素级测量。
| 路线 | 真实感 | 几何保真 | 时间连续性/稳定性 | 成本/时间 | 意见 |
|---|---:|---:|---:|---:|---|
| A Seedream空棚/空间 | 4 | n/a | 静态 | 低 | 背景可用；需要光照/深度匹配 |
| B Seedream+原GLB 3D层 | **4** | **5（完全同一原mesh）** | 静态 | 中低 | **本轮最佳静态融合；继续** |
| C 3D转台+AI静背景 | 3.5–4 | **5** | 3.5（24f真实差异，无黑帧） | 低 | 有前景；静态背景限制 |
| C 2.5D建筑推镜 | 4静态/3动态 | n/a | 3（边缘拉伸） | 低 | 仅animatic |
| 纯3D lookdev（E04 baseline） | 3–4 | 5 | 良好 | 本地CPU | 基线，不靠AI |
| MyBuild内景截图 | 2 | 3–4 | 静态/轻推 | 低 | 空间语义强；画面不商业 |
| AI全图重绘/Seedance（E04历史） | 4 | 2/1 | 3 | 中 | 有摄影/动感，不能保几何 |
| 本地SD1.5环境（E04） | 1 | n/a | 静态 | 181.6s/张 | 负样本 |
| DepthAnything 2.5D产品（E04） | 1 | 1 | n/a | 1.5s | 仅背景/视差，不能产品 |

## 4. 最终必答的八个问题

1. **哪些技术路线真正值得继续研究？** B套（AI空环境+原GLB 3D层+方向匹配光/阴影）、C的3D动画+AI静背景、A的Seedream背景+Depth 2.5D animatic；以及F带相机轨迹控制的video/4D新路线（待真机验证）。
2. **哪些已证明不适合当前目标？** 让AI全图重绘产品/无约束AI视频替代严格几何（E04）；单目2.5D当产品资产；纯2D贴图不做光/阴影匹配；raw SD1.5低步数做环境（E04）。
3. **哪些可组合？** Seedream环境生成→Depth/关键帧→Blender原GLB透明层（匹配方向光/接触影）→3D动画/转台→ffmpeg；2.5D用于非产品路径。AI视频只有作为概念/非严格场景。
4. **哪些工具值得成为Agent可调用的能力？** Blender CLI/Cycles、FFmpeg、本地Pillow/numpy脚本、DepthAnything、Seedream（先通过GUI/CUA，之后有稳定接口再API）；Blender是保真核心。
5. **哪些能力值得MAICut自主开发？** 结构化资产/hash/单位/来源；typed orchestration/状态查询/失败恢复；原GLB结构QA；材质/灯光/相机handoff；成本/重跑记录与审计。**不重造渲染器/大模型**。
6. **哪些直接使用外部工具？** Blender渲染/材质/动画；Seedream等图像/视频生成；Depth/4D/3DGS等重建研究工具；专业声画/调色。
7. **目前最值得投资的技术方向？** **“原GLB为真值的3D层 + AI生成环境 + 自动光照/接触影/相机匹配 + 可重复装配QA”**；同时有限投入4D controlled video（Pixel-to-4D/VerseCrafter类）。不是继续提高单张图的“漂亮”。
8. **能否形成可重复自动化商业视频生产流程？** **当前不能端到端；有一个可重跑的局部装配/QA流程**（31.09s重建一致、QA_PASS）。上游环境生成、镜头审美、光照/相机匹配仍由Harness手工；商业级/多镜头/声音尚未验证。

## 5. 仍然缺的关键能力（下一轮）

- 从背景反推相机/HDRI/光照；自动对齐3D层比例/灭点/遮挡；真实反射/折射；
- 背景随时间/视角变化的**多视角/视频环境**；3D到AI环境的一致相机运动；
- 4D/视频模型若开放访问，做**对象轨迹/相机轨迹控制**，并逐帧检查4个关节/轮廓；
- 真正的LLM planner+工具registry+MCP/CLI执行、失败重试、审片QA；当前只是Harness写规则+一次装配；
- 专业摄影/商业评审与盲评；本报告所有视觉分是主观自审。
