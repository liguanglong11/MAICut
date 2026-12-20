# 02 · MyBuild（MAIBuild）与 Blender 实际对照

日期：2026-12-21 05:30–06:00（Asia/Shanghai）。
本轮所称 **MyBuild = MAIBuild / 3Dbuild**，当前项目 `/Users/wang/projects/3D建模`。这是 **只读调查+实际使用**；未修改其源码，也未在它里面开发任何功能。

## 0. 测试时版本与证据冻结

- 测试开始：`3D建模` HEAD `0397dff`，state r31，round `3DBUILD-20261221-05`。
- 测试期间对方**并行更新**到 `d9f1528`（r33，A0+A1 Design Core）、随后 `10fb9a2/bb5711e/a4a8bb4`（r35，COMMERCIAL-ALPHA-01）。
- 我们实际驱动的是 **`交接包/MAIBuild.html` 05:31:15 构建，3,279,578B，SHA-256 `f4298a8e…`**，整个UI测试期间该构建未变。冻结副本在 `evidence/mybuild_snapshot/MAIBuild.html`。
- 05:51 运行 `node --test mbp/test/*.test.mjs`：**111 tests / 111 pass / 0 fail / 17.19s**。测试期间的r33技术摘要写110/110；r35为111，故按实跑记111。
- r35 技术摘要明确：**真实 LLM Agent / 专业盲评 NOT RUN；overall NOT_VERIFIED；无外部 tool；等待 Human；不得自动启动后续**。
- 我们保存了实际用的 Vena JSON 副本（SHA-256 `69c7f89b…`）、state 快照、git log 和 469 项原 worktree dirty 列表。**原 worktree 的改动不是我们的成果、未清理、未纳入本实验数据。**

## 1. 核心结论（先看）

1. **MyBuild 的真实强项是“结构化场景规格 + 园区/室内陈设 + 参数化生成/体检”**，不是一个通用高保真3D生产软件。它能载入一个真实园区（9栋、17层、51房间、1337摆件），
2. **它可以把我们的LUMA GLB导入为摆件**：实际成功；但归并成1个 `GLB模型` 摆件、43个扁平mesh，丢原节点名/层级/部分材质语义，默认把最长边自动归一到1.5m。
3. **Agent可操作一部分，但无正式公共API**：有内部 `window.__vena.*` 测试hook、UI数值字段和 `window.__venaSpec`；浏览器自动化能完成选中/改尺寸/移位/改旋转/undo/导出。没有面向Agent的稳定接口/MCP/CLI命令能直接做 viewer 场景编辑。
4. **自然语言 = 本地规则模板，不是场景语义理解**：`把luma_open放大到2米` → 返回0；`…并移到桌面上` → 返回1，却新增了一张“桌子1”，没有修改LUMA；`放3棵树` → 确实新增3棵。它不能作为通用Agent的NL编辑入口。
5. **MyBuild没有可用的时间轴/关键帧相机/动作导出**；Blender可做相机弧线动画（本轮实际24帧→1s MP4）和可控lookdev渲染。MyBuild只有视图轨道/室内漫游/固定机位。
6. **协同可行但为单向“接棒”而非无缝往返**：MyBuild导出22.97MB GLB → Blender完整导入23.2s（16,856对象/14,753 mesh），几何和大部分材质块在；但**0相机/0动画、节点/材质多数匿名**，Blender需要重建灯光/相机；之后渲染用了6.03s（局部65 mesh，960×540/12samples，Blender新灯光）。

## 2. 功能对照（同一LUMA GLB / 同一任务）

| 任务 | MyBuild 实际结果 | Blender 实际结果 | 判定/边界 |
|---|---|---|---|
| GLB导入、对象识别、层级、结构 | `#file`接受.glb；先要载入园区域JSON。成功：`已导入GLB摆件 luma_open.glb`，摆件350→351；记录 `类型=GLB模型`，目标尺寸1.5m，base64内嵌1,663,464字符。实际43个mesh；**按代码每个mesh只取首材质、world matrix烘平**；原10个材质/53对象的父级关系消失。无原始对象名/关节语义。 | `bpy.ops.import_scene.gltf` 0.204s；**53对象 = 43 mesh +10 empty，52有父级1root**，10材质，1图像，0相机/灯/动作；dimensions≈2.133×2.156×1.906m。可逐个取 `Mesh_*`/`Node_*`/材质。 | MyBuild：**部分**（展示/摆件可行，语义/层级不够）；Blender：**通过**（可追溯对象） |
| 位置、比例、姿态调整 | 面板字段实测：目标尺寸1.5→2.0、X −10→−8、旋转0→30都生效并触发重建（约2.6–3.6s/次）；视觉位置/大小改变。默认自动把最长边归一到1.5m（不是实际1.5m；原Blender尺寸2.156m最大边）。无按灯臂/关节的局部pivot/姿态；无armature/关节旋转。 | Python直接transform；可设绝对/相对尺寸、pivot、约束、父级、关节pose。原glb有10 empty和网格父级可继续组织。 | MyBuild：**摆件级可用，产品零件级不足**；Blender：**通过** |
| 创建商业展示场景 | 可直接用现有Vena园区/房间、9栋/51房间/1337摆件；能加参数化桌椅树等。实际把LUMA导入C栋1F-2并移动到近景，拍了1600×900展示截图（`mybuild_10_room_luma_closeup.png`）。**无棚拍软箱/任意HDRI/自定义棚**；灯光固定日/夜。 | 可从零建桌、背景、HDRI/面积灯/相机；上一轮+本轮实际出过暗绿棚lookdev三视图、透明白底。 | MyBuild：**环境上下文强、可控摄影棚弱**；Blender：**通过** |
| 场景物体添加、删除、修改 | 有新增摆件、删除、重命名、字段/拖拽；`runPropCommand('放3棵树')`实际新增3件，可Undo。删除按钮/字段有代码；本次没有用UI删除LUMA（不做假成功）。 | 任意添加/删除/改网格/材质/light，bpy脚本可做。 | MyBuild在其参数化域内可用；Blender通用。**不缺** |
| 材质、灯光、环境 | 预置材质/昼夜/GTAO/ACES/辉光；GLB可带原材质，但无节点编辑器/HDRI/软箱/逐材质独立曝光；实际MyBuild截图灯罩上有两处明显渲染瑕疵（`mybuild_10`），高光/融合仍CG。 | PBR节点/bump/clearcoat/HDRI/面光/DOF/AgX全用上；`blender_studio`三视图和透明白底均成功，真实感提升中等但仍是clean3D。 | **应集成**：MyBuild不要重造节点/渲染器 |
| 产品动画+相机运动 | 无时间轴/关键帧/动作导出；只有orbit、预设focus、室内走走看。GLB导出JSON检查0 cameras/0 animations。 | 实际打开上轮studio场景，设置相机弧线关键帧，CPU渲染24帧480×270，ffmpeg成1.00s/24fps MP4（`blender_camera_motion_proof_1s.mp4`）。 | MyBuild：**真实缺口**；Blender：**通过** |
| 渲染及导出 | 浏览器WebGL实时输出：1600×900截图；导出GLB点击`#btn-glb`成功，clean 22,968,616B/56.2s、带Vena full scene；也可保存JSON。没有离线渲染/视频。 | 960×540/20samples CPU约9.7–11.6s/张；可出still、GLB/序列；实际Blender导入MyBuild导出并新打光渲染960×540，6.03s（局部65 mesh）。 | MyBuild：静态输出/数据导出可用；最终画面质量交给Blender |
| 多步骤修改与迭代 | 实际：load→import→select→size→X→rot→undo→export，可重复；改动3s级全量重建+全量JSON；undo只能逐步。新开浏览器后状态不在内存（需保存JSON）；无跨会话自动草稿。 | 脚本可复现、可版本化、可一次改多对象；渲染慢但确定性；undo/autosave是编辑器能力。 | MyBuild：**可用但缺少可审计/批处理API** |
| 可重复性/可恢复性 | JSON是明确真相；我们精确得到同一GLB原始bytes SHA（嵌入后解码=原1,247,596B）。Undo按钮实际生效（rot回0，其他保留）。但UI状态靠浏览器，重建3s，导入等约16s。 | 导入0.204s，完整bpy脚本可重复；渲染约10s；相机动画24f成功。 | MyBuild数据可重复；执行需自动化 hook；Blender可脚本headless |

### 实测耗时（关键，不含我们写脚本/读文档）

| 动作 | 结果 |
|---|---|
| MyBuild启动+加载3.3MB Vena JSON到可操作 | 页面启动约0.17s；整个自动化到 `window.__venaSpec` 约8.6–9.2s；其中控制台单次构建约2.7–3.2s |
| MyBuild导入LUMA到场景可见 | 从整体开始计约25.2s（−JSON就绪9.2 ≈ **16s**）；后续每次参数改动重建2.6–3.6s |
| MyBuild导出clean全场景GLB | **56.2s / 22,968,616B** |
| Blender导入原LUMA GLB | **0.204s**；53对象/10材质 |
| Blender导入MyBuild导出全场景GLB | **23.18s**（16,856对象/14,753 mesh） |
| Blender 960×540 lookdev（20samples，CPU） | 上一轮**9.7–11.6s/张**（HDRI+面积灯） |
| Blender将MyBuild导出局部渲染（960×540/12samples，CPU） | 导入23.18s + 保留65mesh + **渲染6.03s** |
| Blender相机动画proof | 24帧480×270/4samples CPU，实际1s/24fps MP4；本次未逐帧计单帧时 |

## 3. Agent 操作能力对照

评分1–5，只有实测的给分；“—/部分”表示未证明。此表是 **Harness实测自审**，不是产品用户测试。

| 能力 | MyBuild实际 | Blender实际 | 简要证据 |
|---|---|---|---|
| 自然语言需求理解 | **1**（不识别LUMA编辑；误建桌子） | **1**（本身无NL；需Agent写bpy） | 见`qa_mybuild_nlp.log`；Blender无自然语言接口 |
| 场景语义理解 | **4**（有建筑/楼层/房间/摆件/功能/造价的结构化域） | **2**（通用对象/材质/集合，无业务语义） | MyBuild的Vena spec/`__venaSpec`、MBP schema；Blender靠名/用户数据 |
| 对象定位 | **3**（JSON/列表/3D click；我们实际投影点击命中LUMA） | **4**（名字/类型/父级/集合/bpy） | 实际 `selectedProp={pid,loc}`；Blender `Mesh_*`/`Node_*`可访问 |
| 参数化编辑 | **3**（面板字段实测4项；但仅摆件级+规范化） | **5**（任意transform/材质/拓扑/骨骼） | 字段值变化/undo；Blender脚本已做scale/lookdev/camera |
| 多步骤执行 | **2**（无高层Agent API；要UI/私有hook逐步做） | **4**（可完整脚本；无常驻服务） | 我们通过Playwright逐步；Blender一条bpy命令可串完 |
| 场景状态查询 | **4**（`window.__venaSpec`是明确JSON；内部状态丰富） | **5**（bpy对象全可查） | 实际读取位置/参数/parent；Blender objects/材质 |
| 操作结果验证 | **2**（有自检/体检域检查，但无自动视觉/结构QA） | **2**（需自写/外部QA；Blender无自动产品指标） | MyBuild没有发现/报告LUMA材质丢失；我们靠外部截图/哈希 |
| 撤销、恢复和错误处理 | **3**（Undo按钮一次回退成功；新会话无自动恢复；无明确错误恢复语义） | **3**（编辑器Undo/autosave；程序异常要自管） | `#btn-undo`按操作快照回退；代码/实验没有对崩溃恢复作充分测试 |
| 批量处理 | **3**（规则批量“放3棵树”成功；但不可任意批量语义） | **5**（bpy/Python批量） | 实际3棵树返回3；Blender循环24帧成功 |
| 无人工干预完成度 | **2**（本轮靠我们写Playwright；无正式API） | **4**（本轮靠我们写脚本；headless可跑完） | 两边都由Harness代码驱动，但只有Blender有稳定headless入口 |

**评分解释**：这不是“MyBuild很弱”的总评。MyBuild的**结构化语义/design domain是稀缺优势**；它缺的是把这种优势暴露给Agent、并跟高保真工具交换数据的**可编程接口与来源认证**。

## 4. 同一个LUMA的“完整展示场景”尝试

### MyBuild最好结果

- 载入Vena JSON → `focusTo` C栋1F房间2 → 导入LUMA GLB（记录位置[-2.36,63.58,0.45]，默认1.5m）→ `setView` 焦距近景 → 1600×900截图。
- 结果：LUMA置于有沙发、地毯、门/窗的真实Vena室内；可见完整灯形。**但灯罩有两块明显渲染/材质瑕疵、灯光没法像棚拍一样控制；是实时WebGL画面**。环境是Vena已定义的“房间2”，不是为LUMA定制。
- 文件：`evidence/mybuild_10_room_luma_closeup.png`。拍摄时没有选中框；右侧仍是UI，不冒充“干净成片”。

### Blender对照组（可比较质量）

- 上轮原GLB lookdev：深绿台面+HDRI studio.exr+三盏面积灯+暖灯芯点光+相机垂直FOV，960×540/20samples CPU；open/folded/side三张均成功。
- 文件：`../e4a_geometry_lock/evidence/outputs/blender_studio_open_preview.png`及三视图；本轮透明白底`evidence/outputs/blender_luma_matte_open.png`。
- 这组不是与MyBuild完全同棚同镜头（MyBuild做不到等价定制棚）。**同产品/同目标/同评价标准**，但环境条件不可完全等同——这是能力差距的证据，不是我们偷换任务。

### 粗略分项（1–5，只看本次结果）

| 项目 | MyBuild室内展示 | Blender lookdev |
|---|---:|---:|
| 真实感 | 2 | 4 |
| 材质 | 2 | 4 |
| 光照/阴影/反射 | 2 | 4 |
| 环境融合 | 3（有真实软装域；但与LUMA无光色匹配） | 3（统一棚，不真实房间） |
| 摄影构图/镜头 | 2（只能手动orbit/field，无景深控制） | 4 |
| 几何结构 | 4（原GLB顶字节保留；但法线/材质被简化） | 5（同原mesh，只lookdev） |
| 比例/单位 | 2（自动归一到1.5m，未保留真实m） | 5（原始+可控变换） |
| 动态 | 1（无时间轴） | 4（本轮1s相机弧线） |
| 可用作“最终商业画面” | **否**（内部展示/评审用） | **有限近似**（仍clean3D，非摄影级） |

## 5. 差距的性质

- **影响Agent**：无正式API、无headless稳定入口、无稳定实体id语义（每次重导入LUMA id会变：p1-rjyz/p1-2m03/p1-u400/p1-tniw/p1-9von…）；自然语言误匹配；导出节点匿名→Blender侧无法命名定位。
- **影响视觉质量**：没有可调HDRI/软箱/材质节点/景深/路径追踪；实时画面灯罩瑕疵；自动归一化改变真实尺寸；无每mesh多材质导入。
- **仅是功能不一样、对MAICut无影响的差异**：MyBuild不需要支持 sculpt/retopology/骨骼/全量节点编辑器；这些交给Blender，不必复制。
