# E4-A · AI × 3D 视觉生产技术探索与 MyBuild × Blender 对照

**日期：2026-12-21 05:30–06:05（Asia/Shanghai）** · LUMA虚构产品 · Harness-only自审 · **不是 MAICut 产品原生、不发布、不付费、不改 main**

> **MyBuild 在本报告中= MAIBuild/3Dbuild（`/Users/wang/projects/3D建模`）。** 它是独立的活跃产品/原型，不是 MAICut 本体；我们只读调查、实际使用、给建议，**未改它源码**。测试时它是 r31→r35 的活跃 worktree，报告冻结了实际踩到的UI构建。

## 先看这里

- **[总览板 · 1920×1080](deliverables/summary_board.png)**
- [01 · 八方向实际结果](01_EIGHT_DIRECTIONS_REPORT.md)
- [02 · MyBuild vs Blender 实测对照](02_MYBUILD_VS_BLENDER.md)
- [03 · MyBuild↔Blender 协同验证](03_SYNERGY_AND_ROUNDTRIP.md)
- [04 · 差距清单、BUILD/INTEGRATE/COOPERATE/DEFER/ACCEPT 决策与优先级](04_GAP_DECISIONS_AND_PRIORITY.md)
- [05 · 最终必答16问](05_MAICUT_ANSWERS_16.md)
- [qa/qa_summary.json](qa/qa_summary.json)

## 本轮最重要的判断

1. **没有发现能同时保住 LUMA 四段链/五关节并显著提升真实感的AI路线。** 现有3D lookdev（Blender HDRI+面积灯+材质）是本轮唯一几何零漂移的真实感提升（中等，仍是clean3D、非AI）；前轮Seedream/Seedance摄影感更强但改几何，不能算通过。
2. **MyBuild不是“小Blender”，也不能当通用高保真3D工具。** 它的真实强项是**结构化园区/室内语义、规则/风格/参数生成、体检/清单/造价与数据真相源**；实际可导入LUMA GLB作摆件，但会压成1个prop/43扁mesh，原层级/名字/大部分材质名/相机/动画丢失。
3. **MyBuild的Agent/接口层是最大短板。** 没有正式公共API/MCP/CLI场景操作；只有UI、`window.__vena.*`测试hook、`window.__venaSpec`。自然语言是规则模板：`把luma_open放大到2米`→不识别；`…并移到桌面上`→误建“桌子1”；`放3棵树`→3棵。
4. **协同有一条实际通路的单程：** MyBuild导入/摆位→GLB22.97MB（56.2s）→Blender导入23.18s（16,856对象/14,753 mesh）→Blender新灯光/相机→960×540渲染6.03s，成功。**但0相机/0动画、节点/材质大部失名、自动归一到1.5m、无回写**——不是无损往返。
5. **最值得下一轮做：** `原GLB真值 → MyBuild语义摆位 + manifest → Blender保真材质/灯光/相机 → 结构/视觉QA → MAICut打包`。这不是“再试试更长的prompt”，而是一条有明确接口/验证的工作流。详见04/05。

## 核心实测数字

| 实测 | 结果 |
|---|---|
| MyBuild实际UI构建 | `MAIBuild.html` 3,279,578B，SHA-256 `f4298a8e…`，05:31:15构建；冻结在`evidence/mybuild_snapshot/` |
| MyBuild MBP测试（05:51） | **111 tests / 111 pass /0 fail /17.19s**（r35） |
| MyBuild载入Vena JSON、首次可操作 | 8.6–9.2s含页面启动（控制台单次构建≈2.7–3.2s） |
| MyBuild导入LUMA、到mesh可见 | 全流程≈25.2s（约导入+重建≈16s）；43 mesh；base64解码SHA=原GLB；原GLB 1,247,596B |
| MyBuild字段编辑 | 目标尺寸1.5→2.0、x−10→−8、rot0→30实际成功；每次重建≈2.6–3.6s；Undo一次rot→0、其他保留 |
| MyBuild clean全场景GLB导出 | **22,968,616B / 56.2s**；GLB 0 camera/0 animation；节点空名14,411/16,856；材质空名1,569/1,727 |
| Blender导入原LUMA GLB | **0.204s**，53对象（43mesh+10empty）/52有父级/10材质；原bbox≈2.133×2.156×1.906m |
| Blender导入MyBuild导出 | 23.18s；16,856对象；14,753 mesh；局部65mesh渲染6.03s（960×540/12samples CPU，新灯新相机） |
| Blender lookdev（前轮） | 960×540/20samples CPU≈9.7–11.6s/张；原mesh不改几何；3视图 |
| Blender相机动画证明 | 24帧/480×270/24fps，合成**1.00s MP4**（`deliverables/blender_camera_motion_proof_1s.mp4`） |
| Depth Anything V2 Small | 加载9.7s+CPU推理1.49s，960×540 depth；14,400顶点2.5D relief OBJ；只正面浮雕 |
| 真实照片+透明3D合成 | 实做了；明显拼贴感（尺度/光向/遮挡/阴影不匹配），**未过**；Pexels #26747989 免费许可 |
| 本地SD1.5环境图 | CPU 4步512×288，生成181.6s/总189.4s；输出石墙板、不符提示（负样本） |
| 本轮主证据文件数 | 见 `deliverables/checksums.sha256` |

## 八方向（详细见01）

| 方向 | 本轮/前轮实际结果（压缩） | 当前判断 |
|---|---|---|
| A 环境与场景生成 | 前轮Seedream整图环境光感好；本轮Google图工具缺Key（未运行），本地SD1.5环境图石墙、不符提示；无独立可控环境静帧 | **弱/未闭环** |
| B 光照与真实感 | Blender HDRI/面光/材质实际有效且几何安全；AI relight仍不保形；MyBuild实时光弱 | **3D lookdev最稳** |
| C 3D×真实影像 | 本轮真实Pexels照片+透明LUMA合成实际完成，拼贴感明显；需相机/遮挡/光匹配 | **未过；下一步明确** |
| D 动态 | 前轮Seedance单图/两关键帧有真实10s视频但改形；本轮Blender相机弧线24帧→1s成功；MyBuild无时间轴 | **AI概念可用；产品保真用3D** |
| E 材质PBR | Blender参数化材质/bump/coat/HDRI实在；AI材质参考强但改形；完整PBR估计未验证 | **DCC可；AI部分** |
| F 生成3D | 本轮Depth Anything→真实depth→2.5D relief，背面空、四段/关节不可辨；NeRF/GS未做 | **只能背景/视差** |
| G 镜头 | 3D FOV/DOF/相机轨迹可复现；AI提示摄影感有但不精确；MyBuild镜头粗控 | **最终镜头用3D** |
| H 端到端 | 本轮真实跑通 MyBuild→GLB→Blender→render；但无稳定API、丢语义/相机、无自动QA | **单向可；离产品化远** |

## 边界/诚实记录

- **有效实验**：所有输出文件、日志、截图、hash均在`evidence/`+`qa/`可复核；没有以失败充成功。失败包括：A图片工具缺key、SD1.5环境不服从；C贴图明显；部分AI没有结构锁定；Qwen等上轮无输出历史未变。
- **版本动态**：MyBuild repo在测试期间从r31→r35推进（A0/A1 Design Core→Commercial Alpha）；实际UI构建于05:31固定f429…；新Alpha功能未重新经UI测试，只能引用对方文档。**原worktree469 dirty未改、不属于本轮。**
- **无盲评/无专业评测/无Human验收**：全部Harness自审；正式状态 **UNRESOLVED**。
- **没有** MyBuild源码修改、MAICut main修改、商业模式/付费、视频发布、正式产品开发；只给建议，Human决策。
- **重复性**：本地单个条件仅1次，未做≥3重复；Blender相机动画是1s proof不是完整产品片；MyBuild室内展示是UI截图，不是商业级成片。
- 引用外部真实照片：Pexels #26747989（Image Hunter），免费许可；下载到`evidence/real_photos/`。AI环境/素材无版权问题不明时需另行确认。

## 下一步建议（详见04/05）

1. **P0 BUILD**：MyBuild稳定 Agent/headless API + stable IDs + 语义GLB导入（names/hierarchy/material slots）+ 真实单位元数据（不要静默默认1.5m）+ typed ops/validator；
2. **P1 COOPERATE**：Blender handoff manifest（source hash/IDs/units/camera/lighting/animation）→Blender材质/HDRI/相机/动画/Cycles→回执；
3. **P2**：真实影像相机/光照匹配由MAICut外部模块做，不在MyBuild里重造；Depth/2.5D只用作背景；
4. **不要** 在MyBuild里重造Blender的渲染器/节点材质/雕刻/rig/完整动画编辑器。
