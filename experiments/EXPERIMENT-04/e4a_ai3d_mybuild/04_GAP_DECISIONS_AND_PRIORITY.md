# 04 · MyBuild（MAIBuild）能力差距、补强决策与优先级

**授权边界：本文全部是调查结论与建议，不是开发授权。没有修改 MyBuild 源码，也没有替它实现任何能力。**
“MyBuild”是一个在活跃开发中的产品/原型（测试期间 r31→r35）；以下以实际测到的 `MAIBuild.html`（05:31构建，f429…）+ MBP测试（r35时111/111）为准。

## 0. 先定方向：MyBuild不是“小Blender”

不应该复制 Blender。Blender 擅长的是**通用几何/材质/灯光/动画/渲染 DCC**；MyBuild 真正稀缺的优势是：

- **结构化领域语义与真相源**：建筑→楼层→房间→摆件，9栋/17层/51房/1337件；JSON可读、可校验、可解释；
- **参数化生成与规则**：46类生成器、4风格包、13布局卡片、自动陈设、体检、造价/清单导出；
- **约束/审计/成本与可重复**：它可以回答“这个布置是否符合规则、代价多少、生成是否幂等”，这是 Blender原生没有的业务层；
- **新 MBP 内核**：revision/canonical hash、事务/恢复、design domain、设计核心原型（110→111 tests）——但大多仍未接入 viewer/AI Agent，不能当已可用。

**定位建议：MyBuild = 语义场景/设计规则/Agent 操作层；Blender = 保真 lookdev/动画/渲染层；MAICut = 任务理解、编排与质量闸门层。**

## 1. 差距清单（实际测到）

证据简称：`M-import`=`qa_mybuild_edit.log`+`evidence/mybuild_luma_loaded_edited_spec.json`；`M-export`=`qa_blender_mybuild_export_clean_render.log`；`B-lookdev`=`../e4a_geometry_lock/…`；`B-anim`=`qa_blender_camera_motion.log`；`F`=`qa_depth_anything.log`。

### G1 · 语义化 GLB 导入、对象/层级/材质保真 — **BUILD（P0）**

- **MyBuild当前**：需先载入园区JSON；把GLB变为当前层级1个`GLB模型`摆件；43 mesh扁平、按代码只取每mesh首材质、原对象名/父子关系/灯光相机/动作未带入；每次导入id随机（p1-…）。几何字节在（base64 SHA等于原1,247,596B GLB），但不代表场景语义保留。
- **Blender**：0.204s导入53对象（43 mesh+10 empty）、52个有父级、10材质、1图像；可按名字访问/拼装。
- **差距表现/影响**：Agent不能在MyBuild里说“旋转第2关节”“把灯罩材质改金属”；视觉上首材质/节点排序有丢失风险；下游Blender导出匿名→无法用ID追踪。影响AI Agent操作和结构验证，是**最大短板**。
- **A 自身补强**：只扩到“语义导入”：保留来源名、父子、材质槽、稳定sourceId、原始bbox、单位、哈希；不做任意网格建模。**推荐主方向**。
- **B 调Blender**：把任意产品完整导入/拆分/重建在Blender做，MyBuild只收代理/摆件；可行但不解决MyBuild的Agent语义层。
- **C 其它成熟工具**：glTF parser / Assimp / Unreal；能读但不能代替MyBuild的领域结构，增加依赖。
- **D 协同**：Source asset hash+节点清单+material slots进handoff manifest，Blender按清单建场景，再回传状态。**近期落地用D，长期需要A的稳定字段。**
- **处置：BUILD（P0）；短程先与Blender COOPERATE。**

### G2 · 正式 Agent / Headless 场景 API 与稳定实体ID — **BUILD（P0）**

- **MyBuild当前**：只有内部 `window.__vena`（`setView`, `clickAt`, `runPropCommand`, `exportGLB`, `undo`…，很多还是“调试/测试钩子”）、UI数值输入、window.__venaSpec；没有正式MCP/HTTP/CLI做viewer场景操作。对象id每次随机；重导入同一资产无法稳定引用。
- **Blender**：`bpy` + `--background`；我们无需GUI完成导入/变换/材质/相机/动画/渲染。Agent能写代码并验证。
- **差距/影响**：Agent目前必须Playwright + DOM + 私有hook；脆弱、慢（加载9s，改一次3s）；不能做可靠批量/并发/回归；也不能自动unit-level QA。
- **A 自身补强**：稳定实体ID、动作清单（get/set/select/transform/delete/export）、结构化错误、查询/校验；本地API+CLI/MCP可选。**最值得优先投**。
- **B Blender**：用bpy替代场景操作；MyBuild失去语义层价值，且Vena规格重建成本高。
- **C 其他**：仅用Playwright继续；可演示，不应作为正式接口。
- **D 协同**：MyBuild API→handoff manifest→Blender plugin/bpy runner→结果回执；API先做最小的。
- **处置：BUILD（P0）。**

### G3 · 真实单位、比例与资产来源的显式元数据 — **BUILD（P0）**

- **MyBuild当前**：导入默认 `目标尺寸_m=1.5`，把最长边自动归一到1.5m；同一LUMA的Blender原世界尺寸是约2.133×2.156×1.906m。用户能看到`缩放`，但“真实产品尺寸”不是自动保留/验证的。UI还把目标尺寸/缩放混在一起。
- **Blender**：保留原单位/尺寸；可显式scale应用/测量。
- **影响**：产品比例失真是“结构通过”仍不应接受；Agent用错尺寸会使合成/遮挡/相机匹配全错。
- **A BUILD**：导入时保存`source_bbox_m`/`source_units`/`source_scale`；默认不静默归一；提供显式`fit longest edge`。校验target/size/rotation；优先做。
- **B Blender**测量；C glTF validator；D manifest共享同数字、单位、原始bbox。
- **处置：BUILD（P0，小改动大影响）。**

### G4 · 自然语言→结构化计划（不是模板匹配） — **COOPERATE（P0/P1）；不建议BUILD LLM进MyBuild**

- **MyBuild当前**：自然语言框是本地规则：只识别预定义生成器的名词/数量/尺寸；实测`把luma_open放大到2米`=0；`并移到桌面上`=返回1却新增“桌子1”，LUMA未改；`放3棵树`=真新增3。读取文本的简单正则还会误匹配。
- **Blender**：无原生NL；但在Harness里可由LLM把意图写成bpy并执行；需要自己验证/限制。
- **影响Agent**：仅靠MyBuild NL会误操作/污染场景；不能让它接受自由编辑。对最终视觉也不可信。
- **A 自身补强**：不要内嵌LLM；把意图词映射到有限动作+槽位（`move`, `rotate`, `resize`, `set_material`）并校验类型。
- **B Blender**：同样不以NL为原生接口；用Agent生成脚本。
- **C 其他**：外部 LLM planner（DeepSeek Harness/MAICut）解析需求为MBP style plan；规则/约束校验后才执行。**推荐。**
- **D 协同**：Planner → typed ops → MyBuild API → Blender output → validator → human approve。
- **处置：COOPERATE（P0）；MyBuild只扩typed ops，LLM不内嵌。**

### G5 · 节点/PBR 材质编辑与材质槽控制 — **INTEGRATE（P1）**

- **当前**：MyBuild实时材质/颜色/基础贴图、昼夜/画质；GLB导入取首材质；无每材质节点/HDRI曝光/着色器编辑器。Blender：Principled/bump/clearcoat/HDRI等（上轮lookdev实际使用）。
- **影响**：视觉真实感上限被锁住；Agent不能调“灯罩粗糙度、黄铜清漆、内衬点阵自发光”；只影响视觉和部分材质QA，不影响布置语义。
- **A**：在MyBuild实现节点编辑器=重造Blender，**不推荐**。只BUILD“材质槽/元数据/overrides registry”，把lookdev参数写清楚交接。
- **B**：Blender全权材质/节点/贴图；这是主路线。
- **C**：Substance/Poly Haven等PBR资产；在Blender中使用。
- **D**：MyBuild保留材质槽ID/名称/颜色/可选覆盖；Blender映射到Lookdev preset，渲染再反馈预览。
- **处置：INTEGRATE（P1）；MyBuild只做元数据。**

### G6 · HDRI/影棚布光、反射与曝光控制 — **INTEGRATE（P1）**

- **当前**：MyBuild固定day/night、内置材质/天空、GTAO/bloom/ACES；不能加任意HDRI/面积灯/DOF；实际房间LUMA为平光，灯罩瑕疵明显。Blender：studio.exr HDRI+3面光+暖点光、FOV/DOF可设；三视图成功。
- **影响**：这是摄影真实感主要差距，用户能直接看到。
- **A**：MyBuild若自研lighting renderer会重复成熟；至多做“灯光预设/相机灯光列表”的声明。
- **B**：Blender负责灯光；**推荐**。
- **C**：Houdini/Unreal等可替换，但无证据优于Blender当前流程。
- **D**：MyBuild声明场景灯光和曝光意图；Blender根据preset实现。
- **处置：INTEGRATE（P1）。**

### G7 · 路径追踪、景深与画质渲染 — **INTEGRATE（P1）**

- **当前**：MyBuild是实时WebGL（GTAO/ACES/辉光）；没有离线/路径追踪/真实DOF；Blender Cycles CPU 960×540/20samples ≈9.7–11.6s/张，本轮透明白底渲染~4.5s、MyBuild导出局部渲染6.03s。
- **影响**：最终logo级商业画面、金属反射、柔光接触影差距。
- **A/B/C/D**：A重写渲染器不划算；B Blender Cycles/Eevee；C其它渲染器未见必要；D 只做render job提交/结果回执。
- **处置：INTEGRATE（P1）；不做自己渲染器。**

### G8 · 时间轴、相机关键帧、动作/相机导出 — **COOPERATE（P1）**

- **当前**：MyBuild无时间轴/keyframe/动作；GLB导出0 cameras/0 animations；视图只是orbit/漫游。Blender本轮实际用相机弧线关键帧渲染24帧480×270/24fps成1s MP4；上一轮3D基线也有运动真值。
- **影响**：没有动态视频能力；Agent无法做“产品登场”“镜头运动”任务；是显性缺口。
- **A**：MyBuild加完整动画编辑器=重复重造，**暂缓**；可先BUILD“camera/light/pose 列表 + 可导出JSON”的声明式镜头表。
- **B**：Blender完成关键帧/约束/渲染；**主路径**。
- **C**：可汗/Houdini等；无必要。
- **D**：MyBuild镜头表→Blender bake→render→回传MP4+元数据；需要单向契约。
- **处置：COOPERATE（P1）。**

### G9 · 网格/关节级建模、POSE、RIG 与动画 — **INTEGRATE（P1）；CAD内核 DEFER**

- **当前**：MyBuild无几何/骨架/关节；GLB只是整件摆件。Blender可以按mesh/geometry/armature/约束编辑；本轮实际使用对象层次和相机动画，但未做产品关节rig。
- **影响**：无法“调第2关节弯20°”；但LUMA结构应主要在原GLB+动画里保持，AI/场景工具不应改。
- **A**：BUILD 完整几何内核/约束求解/CAD，成本大、非当前MAICut主路；**DEFER**（可未来）。
- **B**：Blender网格/armature/约束/变形；**推荐**。
- **C**：Houdini/Blender/Manifold等；当前证据不足，先不引入。
- **D**：MyBuild只存“pose/actuator参数”并校验范围，Blender执行并回传。
- **处置：INTEGRATE（P1）；几何内核 DEFER。**

### G10 · 跨工具稳定交接契约（node/identity/camera/materials） — **COOPERATE（P1）**

- **当前**：我们实测了单向全GLB（22.97MB/56s）→Blender；节点/材质多数匿名，0相机/0动画；extras有空JSON但Blender不认其业务语义；无法按源id定位LUMA。
- **Blender**：glTF可读，但丢names→无法audit。
- **影响**：任何自动编排都会在命名/身份处崩；无法验证“渲染的是同一产品部件”。
- **A**：在MyBuild实现canonical manifest（source hash、稳定ID、node path、materials、units、camera/lights/animation）；**建议BUILD小范围**。
- **B**：Blender端写导入脚本读extras并重建映射；可行但要额外开发。
- **C**：glTF/IFC/USD/Blender native等；USD可能更丰富但当前我们没实测，不预设。
- **D**：**manifest + GLB + roundtrip test**，先单资产后全场景；我们本轮已验证单资产b64完整性及全场景导入，但未验证回写。
- **处置：COOPERATE（P1）。**

### G11 · 真实照片/视频匹配与合成（相机标定、遮挡、阴影、色彩） — **DEFER（对我的Build）/由MAICut未来协同**

- **当前**：MyBuild只有实时插画/3D显示，无匹配真实相机、无raycast occlusion；本轮实拍Pexels合成明显拼贴（灯偏大/光向错/阴影弱），Blender也无自动求解；需要专用CV/3D跟踪。
- **影响**：目前不能当商业实拍替代，只能做内部草图；对MAICut未来“3D产品入真实影像”重要，但非MyBuild直接能力。
- **A**：MyBuild里做标定/光照估计/合成=离域；DEFER。
- **B**：Blender可手动匹配相机/渲染阴影，但不是自动；可先验证手工镜头。
- **C**：Stable Diffusion/ControlNet、Depth Anything（本轮F实测）、视频合成/跟踪、Nerf等；需要另立实验，当前未验证端到端。
- **D**：MAICut编排“相机标定→Blender渲染→外侧合成QA”；MyBuild只给摆放/结构/语义。
- **处置：DEFER（P2，不建议在MyBuild内做）；以MAICut独立模块COOPERATE。**

### G12 · 增量化、性能与大项目可扩展性 — **DEFER（P2）/可接受现在**

- **当前**：MyBuild加载3.3MB JSON+场景8.6–9.2s、全量重建2.6–3.6s/次；1337摆件；MyBuild已有缓存/并行/回归。MBP有shard/storage/cache实验。Blender全场景导入23s；大批量渲染非重点。
- **A**：增量diff/局部重建；MBP已有基础、可评审/择优接；**暂缓**（会动核心，不在本轮授权）。
- **B**：Blender batch/headless；大规模渲染可能需。
- **C**：外部 job queue/worker。
- **D**：MyBuild持久化handoff+Blender agent。
- **处置：DEFER（P2）；先解决语义/接口再做性能。**

### G13 · 专业DCC细节（雕刻、重拓扑、毛发、布料、流体、模拟、复杂shader图） — **ACCEPT（不补）**

- 这些都是Blender/专用工具多年积累，MyBuild没有也不应做；MAICut用它们就调用外部。
- **处置：ACCEPT（永久不复制）；通过INTEGRATE。**

### G14 · 领域语义、规则/成本/审计、生成器 — **BUILD（保护/强化差异化优势）**

- MyBuild真优势：9栋/17层/51房/1337件、46生成器、4风格、13卡片、体检/清单造价；MBP新设计核（111 tests）但UI未接。Blender无对应。
- **处置：BUILD/保优势（P1），不靠“更像Blender”；优先让这些语义可被Agent调用，而不是添渲染功能。**

## 2. 建议的优先顺序（按MAICut未来价值）

**P0 · 先做这三件，不做其它大而全：**
1. **G2 稳定的Agent/headless场景API**：读/查/改/选中/导出/错误码/校验；把 `window.__vena` 测试钩子升格为正式契约；稳定实体ID。无此，AI无法可靠编排。
2. **G1+G3 语义化GLB导入/资产合同**：保留来源hash、名称/层级/材质槽、原bbox+unit；默认不静默改真实尺寸；semantic import的实质。
3. **G4 外部LLM planner + typed operation/validator**：MyBuild不内嵌LLM；Harness/MAICut先出plan→校验→typed ops；防止“桌子1”式误匹配。

**P1 · 用外部专业工具补，不重造：**
4. **G8/G10/G5/G6/G7**：声明式camera/lighting材料preset + 可验证handoff manifest → Blender bpy runner（灯光/材质/镜头/动画）→ render → 结果记录。此前单程已验证；下一步补manifest/回写。
5. **G9** 产品关节/建模/rig：调Blender；MyBuild只保存“意图/参数”。
6. **G14** MBP设计核/规则/成本等接Agent API（已有基础，别另起炉灶）。

**P2/暂缓：**
- G11真实影像匹配/合成：MAICut未来独立模块，不在MyBuild里重造；本轮的简单贴图合成未达可用。
- G12性能/增量：等API/语义稳定再做。
- G9的CAD/几何内核；G13专业DCC；自研渲染器；自研节点编辑器；自研完整时间轴编辑器。

## 3. 最值得/最不该

| 问题 | 结论 |
|---|---|
| 最值得补强 | **稳定Agent API + 语义导入（层级/ID/材质/单位）+ typed validator** |
| 最优先外部接口 | **Blender**：GLB+manifest；灯光/材质/相机/关键帧/渲染；以及Harness的LLM planner（外部） |
| 可暂缓 | 增量性能、完整渲染器、几何CAD内核、完整timeline UI、真实影像匹配算法 |
| 不值得重复开发 | Cycles级路径追踪、节点材质、雕刻/重拓扑/rigging/模拟、一般DCC建模、任意视频编辑器 |
| MyBuild长期独特优势 | **设计语义×场景约束×成本审计×Agent可操作的确定性工作流**（不只是“3D查看器”） |
| MyBuild与MAICut关系 | MyBuild是可复用的上游语义/布局资产层，不是MAICut本体；不要为了方向而绑死单一软件 |
