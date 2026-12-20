# 05 · 最终必答16问

依据：本实验的实测，不接受“看起来像”“工具名字”或计划作结果。分数为Harness自审。

## 视觉技术

### 1. 原有八个方向分别取得了什么实际结果？
见 [01_EIGHT_DIRECTIONS_REPORT.md](01_EIGHT_DIRECTIONS_REPORT.md) 的逐项证据。压缩版：
- **A环境**：前轮Seedream整图出过好的棚光/暗绿环境；本轮`generate_images`无API Key，本地SD1.5 4步输出石墙板、不符提示，是负样本；没有独立可控/多视角环境资产。
- **B光照**：Blender HDRI+面光成功、几何安全、真实感中等提升；AI relight仍受几何/可执行限制。
- **C实拍融合**：本轮真实Pexels照片+透明LUMA已实际合成，但明显贴图感（尺度/光向/阴影/遮挡），**不通过**。
- **D动态**：前轮Seedance单图/两关键帧实际有10s、有动感/摄影感但改形；本轮Blender 24帧相机弧线→1s MP4成功；无新AI约束视频。
- **E材质**：Blender参数化材质（bump/coat/HDRI）效果实在；AI材质只做到参考/改形；完整PBR贴图自动估计未验证。
- **F生成3D**：本地Depth Anything V2→实际depth+14,400顶点2.5D浮雕，侧面暴露只是单面纸，不能产品级；NeRF/GS未做。
- **G镜头**：3D FOV/DOF/相机弧线可复现；AI提示可生成摄影感但不可精确复现。
- **H端到端**：真实打通MyBuild→GLB→Blender→渲染（单程）；工具间丢语义/相机，依赖脚本，无自动视觉QA。

### 2. 哪些方法真正提升了最终视觉效果？
- **仅3D lookdev**：Blender HDRI/面积灯/材质改善确实提升（medium），且几何零漂移。**非AI**。
- **Seedream/Seedance**：材质、光、接触影、镜头感明显更像摄影；但已证改形，不能算产品结构通过。它适合概念/风格，不是产品终稿。
- **ControlNet-depth**：粗形约束真实有效，但没有显著真实感提升。
- **F 2.5D**：只适合背景/视差，不是产品视觉终稿。

### 3. AI环境生成、真实影像融合和3D光照匹配能否组合？
**本轮没有证明能。** 本轮分别做了：（1）真实照片（Pexels）与透明3D的简易融合——失败；（2）3D lookdev成功但不是AI环境；（3）AI环境独立生成无输出。要实现组合，必须解 **相机/FOV/灭点、地面接触、遮挡mask、光照方向/色温/曝光、反射**，这些在本轮简易合成中都不够。建议在相机/光线匹配未过前，不把“AI环境+实拍+3D”作为可用方案；最多用于 moodboard/概念。

### 4. 哪些技术适合静态图像，哪些适合动态视频？
- **稳定静态**：Blender原GLB lookdev、MyBuild结构化场景截图；结论不可拿去冒充摄影级。
- **AI静态**：Seedream材质/氛围强，但结构不可靠；ControlNet-depth只粗形。若只做海报/概念，AI可；产品几何锁定没通过。
- **动态**：3D baseline/Blender相机动画稳定；Seedance能出流畅摄影感但结构漂；本轮无几何锁定的AI动态。
- 对产品：**先静态结构，再动态**；若静态都不保，不要用视频模型掩盖。

### 5. 哪些组合路线值得继续？
1. **最高优先**：原GLB真值→MyBuild语义摆位/场景规格→稳定manifest→Blender lookdev/camera→结构QA→MAICut打包。
2. **AI研发线**：3D depth/canny/lineart+mask多参考→高分辨率真正的control模型→自动结构/关节评测；仅做候选。
3. **低风险AI辅助**：背景/环境情绪板、2.5D远景、材质参考；与产品主体分开。
4. **F场景生成**：持续只做背景/远景；不要把单目depth当产品几何。

## MyBuild 与 Blender

### 6. MyBuild当前真实能力边界是什么？
- 实际能：加载Vena JSON（9栋/17层/51房/1337摆件）；三维查看、下钻、选物、字段改位置/旋转/尺寸、Undo、参数化生成/陈设/体检/清单；导出GLB；显示web实时场景。导入LUMA GLB实际成功。
- 实际不足：GLB导入只是1个prop，43mesh扁平、丢原层级/名/多材质；默认自动归一到1.5m；无 path-trace/节点材质/HDRI/动画时间轴/相机导出；无正式Agent API，只private window hook + UI；自然语言规则会误匹配（“桌面”→新增桌子1）；MBP110→111 test、Design Core/Alpha仍待评审/NOT_VERIFIED，不是可直接产品化。
- 定位：结构化场景/规则/语义层；不是通用DCC。测试版本活跃（r31→r35），使用固定HTML snapshot f429…；无源码改动。

### 7. MyBuild相较Blender最有价值的优势是什么？
**结构化、可审计的领域语义**：JSON真相源、建筑→楼层→房间→摆件、参数化生成器、规则/风格/体检/造价与可重复非破坏操作。Blender有通用几何/渲染，但没有这些业务层。MyBuild适合做“让Agent理解并操作园区/室内/陈设”的**语义控制器**。

### 8. MyBuild目前最大的能力短板是什么？
**没有稳定的 Agent 可操作语义API + 资源语义导入/交接**。表现为：门G1/G2/G3 — 对象/层级/单位/材质槽不保、id随机、只能UI/私有hook、自然语言误匹配。它同时卡住自动化和视觉质量。渲染/动画弱是事实，但可以外接Blender，不必自研；语义API不能随便外包。

### 9. 哪些差距值得内部补强？
**P0 BUILD：**
- 正式 headless/Agent 场景 API（query/transform/select/export/错误码/稳定实体ID/批量）；
- 语义GLB导入（来源hash、名称/父子/材质槽、sourceId、原bbox单位）；
- 真实单位/尺度，默认不静默归一到1.5m；
- typed operations + validator（可先外部plan，内部校验）；
**P1 BUILD：** MB P设计核/事务/状态接进viewer（已有原型，不另造）；可传的相机/灯光/材质preset声明；回归/审计。
**不做：** 自研渲染器、节点编辑器、完整动画编辑器、CAD/骨骼/雕刻/重拓扑（Blender/成熟工具）。

### 10. 哪些能力应直接调用Blender或其他成熟工具？
- **Blender**：任意GLB高保真导入/层级；精细网格、关节/rig、PBR节点、HDRI/面积灯/DOF、相机关键帧、Cycles渲染、GLB导出；本轮实证0.204s原GLB导入、lookdev约10s、24帧相机动画、MyBuild导出23.2s导入+6s局部渲染。
- **AI图像/视频**：Seedream/Seedance等用于概念/氛围/材质参考；先做有边界的非结构层，不拿它当结构真值。
- **Depth**：Depth Anything等只做背景/视差/2.5D proxy。
- **其他**：相机跟踪/合成/上色/音频等将来按任务选，尚未本轮验证，不预设答案。

### 11. MyBuild与Blender协同是否实际可行？
**可行，但仅“单向接棒”，非无损往返。** 实际：MyBuild导入/摆位→clean GLB22.97MB/56.2s→Blender导入23.18s（16,856对象/14,753 mesh）→局部65mesh→Blender新灯光相机→960×540渲染6.03s成功。几何保留可验（19/19顶点数）；但0相机/0动画、节点/材质大部匿名、单位被归一、无回写。需稳定manifest+稳定ID+相机/灯光/动画交接契约才有生产价值。

### 12. MyBuild未来应该形成什么差异化能力？
**不是“小Blender”，而是“Agent-native 设计语义与约束场景层”**：自然语言/需求→设计意图→结构化场景/布局约束→可审计操作→成本/合规/质检→交给Blender等保真渲染再由MAICut编排。护城河是领域schema、规则/造价/诊断、可重复+可解释的操作，不是节点材质或Cycles。

## MAICut产品方向

### 13. 哪些视觉能力值得成为MAICut原生能力？
1. **产品/场景语义与资产真值**：4段/5关节结构定义、资产hash/单位/bbox/来源、license/provenance；固定并验证源模型。
2. **Agent原生工具编排+typed ops/校验**：需求→计划→类型/约束检查→执行→状态查询→结果回执；可恢复/可复现。
3. **结构/视觉QA闸门**：部件数/关节、重投影/深度、光照/曝光/构图检查；未通过不自动发。
4. **可复用handoff manifest与产物索引**：MyBuild/Blender/图像/视频的版本、hash、参数、分数。
5. **控制资产生产**：从3D自动生成depth/normal/lineart/mask/keypoints/camera；这是AI增强的安全输入（前轮证明depth仅粗形，需加约束和评测）。

### 14. 哪些能力应该作为外部工具集成？
- **高保真3D/渲染**：Blender（几何/材质/灯光/相机/动画/渲染）——本轮最有价值的外部接口。
- **语义场景/约束布局**：MyBuild/MAIBuild——以manifest/API合作，别按渲染器用。
- **AI图像/视频**：Seedream/Seedance等——概念、氛围、非结构增强；满足结构QA才用。
- **Depth/2.5D**：Depth Anything等只背景/视差。
- 其他PBR/合成/跟踪/专业设计工具，按具体任务验证，不预设立场。

### 15. Agent应该通过什么方式编排这些工具？
**状态驱动的 typed-workflow，而不是只会发prompt：**
1. Plan：需求→显式任务/约束（保留、可变、必须拒绝项）。
2. 读取真实状态：scene id、bbox、hash、对象/单位；缺数据先索取/测量。
3. 校验计划：schema/结构/许可/代价/单位；对不确定项提问或标NOT_VERIFIED。
4. 执行：通过**稳定API/CLI/MCP**调用MyBuild或Blender `bpy --background`；绝不以“模型口头说完成”当结果。
5. 验证：检查渲染/导出文件、对象计数/几何hash/多角度图；QA不过→修或报告失败。
6. 记录：参数/版本/耗时/人工介入/失败；保留rollback。
7. 对生成式/高风险不可逆动作，Human批准；本轮只研究不改源码。
我们实际试过：window.__vena hook/Playwright、bpy脚本、GLB/场景导出；只有bpy是稳定无头入口，MyBuild需补正式接口。

### 16. 哪条完整工作流最值得下一轮深入验证？
**工作流 P1（产品保真优先）：**
`原LUMA GLB（冻结hash/四段五关节）→MyBuild加载Vena/指定室内；用typed ops设置目标尺寸、位置、旋转（保留真实单位）→导出手续齐全的manifest+GLB→Blender按ID导入；打光/HDRI/相机→Cycles渲染静帧+相机弧线→结构QA（部件数/比例/链接/素材hash）→MAICut质检与打包。`
- 下一轮可验收的东西：同一LUMA的**完整一个产品展示场景**（不是只有1s proof）＋一支相机运动短片；同机位/同光对比MyBuild实时结果；稳定ID/单位/no silent normalize；导出可复建、0语义丢失；全流程无人工点击。
- **不要在同一轮把未验证AI环境/实拍融合硬塞进去**；那是P2分支，等相机/光线匹配有客观指标再合流。
- 若资源允许再并行：`depth+canny/lineart+mask`约束AI小样，只做候选，不抢主线的可靠性。

**一句话：最值得下一轮深入的不是更强AI生图，而是“MyBuild语义场景 + Blender保真渲染 + Agent校验器”这条可审计、可复现的完整生产链。**
