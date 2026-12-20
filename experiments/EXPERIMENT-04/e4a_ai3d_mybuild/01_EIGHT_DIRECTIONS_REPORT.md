# 01 · AI×3D视觉生产：八个方向的实际结果

范围：沿用前3轮实际实验与资产，加上本轮新增实测。**前轮的证据标“前轮”；本轮新做的标“本轮”。**不把工具/论文/计划列为结果，也不把失败重命名为成功。

## 地图（先看）

| 方向 | 已验证的结果 | 主要短板 | 当前判断 |
|---|---|---|---|
| A AI环境与场景生成 | 前轮Seedream/Seedance在“环境+产品”整图里做出可信深绿棚、台面光；本轮尝试AI环境底板，见 §A | 无可控场景图/多视角一致性；生成环境仍难和3D相机匹配 | **辅助/未闭环** |
| B AI光照与真实感匹配 | 前轮Seedream材质光感强；本轮/前轮Blender HDRI+面积灯实际做几何安全lookdev | AI relight不能保几何；MyBuild实时光弱 | **3D lookdev是现阶段最稳** |
| C 3D产品与真实影像融合 | 本轮Pexels实拍+透明LUMA合成实际完成，但明显贴图感（尺度/光向/遮挡不对） | 需要相机标定/遮挡/阴影/色温匹配；本轮手工层面未解决 | **未达可用；有具体下一步** |
| D AI动态环境与产品视频 | 前轮Seedance单图/两关键帧有10s视频，摄影感较强；本轮Blender 24帧相机弧线成功 | AI视频继承改形；MyBuild无时间轴；本轮无新的AI约束视频 | **动效概念可用；产品交付未过** |
| E AI材质与PBR增强 | 前轮/本轮Blender重参数化材质、bump/clearcoat/HDRI，真实感中等提升；Seedream材质更像照片但改形 | AI材质编辑缺几何锁定；没有PBR贴图估计完整链 | **DCC lookdev可靠；AI材质为条件性** |
| F AI生成3D场景与空间资产 | 本轮Depth Anything V2 Small从图生成真实单目深度+2.5D relief网格并渲染预览 | 看不到背面、四段链/关节糊、非可编辑实体；NeRF/GS未验证 | **只适合背景/视差，不可产品替代** |
| G AI摄影、镜头与商业设计 | 前轮提示词/模型能出摄影感；本轮Blender FOV/DOF/相机轨迹可复现；MyBuild镜头粗控 | AI镜头不可精确复现；MyBuild无镜头表；缺少品牌级设计验证 | **概念可用，最终镜头用3D** |
| H 端到端AI视觉工作流 | 前轮多条串行管线和本轮真实 MyBuild→GLB→Blender→渲染、渲染样例 | 无正式API；每步手工/脚本，互操作丢语义/相机；无自动QA通过 | **可运行的部分管线；离产品化远** |

## A · AI环境与场景生成

**前轮实际证据**：前轮Seedream 5.5对LUMA图像做整图重绘，输出带真实感的深绿背景、桌面和光池（`../e4a_structural_reality/evidence/outputs/seedream55_open_redraw.png`等）。这证明AI能把“环境/灯光”作为整图上下文生成得像摄影，但没有把环境作为独立asset或可复用场景，而且产品几何不可信。

**本轮实际尝试**：
- `generate_images`调用失败：环境提示词不能执行，报`generate_image requires the Google Gemini API key`——缺配置，**不是模型能力结论**。
- 本地SD1.5 text2img（CPU，512×288，4步，seed20261221）：**实际出了图**，生成181.6s（总189.4s）。但结果是不符合提示的**石墙板/苔藓壁面**，没有深绿灰泥墙、胡桃木桌、桌面光位或可用空台面（`evidence/outputs/sd15_env_studio_512x288.png`、`qa_sd15_env.log`）。这是低质量/提示不服从的真实负样本，不能算可复用环境资产。
- 用Pexels真实照片#26747989做环境底板（C使用），不是AI生成；记录来源、许可和保留尺度。

**结果/限制**：本轮没有拿到可用、可控的空场环境图：当前图片工具缺Google Key（未执行），本地SD1.5小步数图不服从提示。前轮Seedream的环境/光感只能作“整图氛围”弱证据，不能当可复用空间资产。把AI环境与精确3D相机匹配仍是人工过程。**建议**：把AI环境当背景/情绪板或非结构背景；结构、透视和产品几何用3D/实拍。下一步若能重接图片模型（或更可控的深度/线稿条件），做**同相机、空板、无产品**的独立生成并评测。

## B · AI光照与真实感匹配

**实际证据**：
- **Blender 5.3 Cycles CPU lookdev（前轮/本轮复用）**：原LUMA GLB不改mesh。HDRI `studio.exr`+3盏面积灯+暖色灯芯点光；材质加微噪bump/roughness/clearcoat；deep-green台面。960×540/20samples约9.7–11.6s/张。三视图成功，真实感提升中等，仍clean3D。
- **Seedream 5.5重绘（前轮）**：材质/机内光更摄影，但几何改形；不可把光感成功算结构成功。
- **本地ControlNet-depth（前轮）**：v1/v2、folded/side；粗形可跟，真实感没显著提升。
- **MyBuild实时生光（本轮）**：实际在Vena房间导入LUMA后有环境色和自发光，但灯罩两块明显瑕疵、无HDRI/面积灯可控。
**结论**：本轮能确认的不是“AI relight已经稳”，而是**3D-based HDRI/面积灯**能几何安全提升光感；AI relight/环境匹配仍受几何/可执行限制。**推荐**：Blender lights＋HDRI作保真层；AI只给光感参考。

## C · 3D产品与真实影像融合

**本轮实际做的**：
1. 用同一原GLB在Blender生成**透明底RGBA** LUMA（Cycles CPU，960×540，20samples，`film_transparent=True`，隐藏棚桌/背景）。
2. 下载并使用**Pexels真实照片#26747989**（Image Hunter，免费许可）wood desk窗边房间。
3. 把透明LUMA alpha缩放至180px高，放到右侧桌面，人工加接触影/柔影和轻微暖色（不替换背景）。
4. 文件：`evidence/outputs/composite_real_photo_luma_open.jpg`、`compare_real_photo_before_after.jpg`、`composite_real_photo_meta.json`。

**实际结果**：**明显拼贴感**——灯偏大、压住地球仪/桌面边界；透视不完全匹配；光向（照片窗光右，LUMA主光偏左）；阴影弱/遮挡无逐像素；不是商业成片。
**结论**：我们的简易2D合成**不通过**；这证明了融合需要真正相机匹配（focal/FOV/vanishing lines）、地面平面、遮挡mask/阴影捕捉、光照方向/色温/曝光匹配；不是“贴透明PNG”就行。
**下一步**：用Blender相机追踪/手工匹配先复现照片机位+光线，再合成；用真实照片做inverse light估计；本次未验证。真实视频融合本轮未做（属于D/C下一步）。

## D · AI动态环境与产品视频

**前轮实际证据**：
- 前轮3D baseline 97f/4.04s折叠→展开→亮灯；直接AI Seedance2.0 Mini 10.08s、LTX2.5 2.04s（见`../e4a_visual_lab/`）；
- 前轮两关键帧 Seedream→Seedance 10.08s、1280×720/24fps/241f：摄影感/连续性比初轮好，但继承重绘改形（`../e4a_structural_reality/deliverables/clips/04_Seedance20Mini_two_keyframes_unfold_10s.mp4`）。

**本轮实际做的**：
- MyBuild没有时间轴/keyframe/动作；导出0 animations。它只能手动orbit/室内漫游。
- Blender实际用上轮studio场景设相机弧线关键帧，CPU渲染24f/480×270/24fps→`evidence/outputs/blender_camera_motion_proof_1s.mp4`，1.00s、24f，镜头确实移动。不是新AI视频样本，只是相机运动能力实证。
- AI动态约束视频本轮未产出；不把前轮Seedance当结构通过。

**结论**：**真实产品运动**当前最稳是3D/Blender；AI动态适合风格/概念/非产品特写；要让AI动态可靠，必须先有每帧3D条件（depth/pose）并验证。MyBuild要参与动态，最低限度需要camera/light/animation声明可交Blender。

## E · AI材质与PBR资产增强

**实际证据**：
- Blender lookdev（前轮/本轮）：在原GLB材质上调整roughness/metal/clearcoat/noise bump、HDRI/软箱；高光/反射更真实；但未做真正PBR贴图估计（albedo/normal/rough/metal）或UV烘焙。
- Seedream5.5（前轮）：材质颗粒、接触影更摄影；但改几何。
- 本轮透明matte/清场导出沿用原材质：MyBuild导入时只取每mesh首材质，颜色/材质语义损失风险；MyBuild截图灯罩瑕疵可见。
**结论**：材质改善目前是**参数/光照层面**，不是“AI PBR自动生产”。AI可做外观参考但不能在无结构约束下用于产品。下一步：单独测材质分割/参数估计/纹理烘焙；本轮无此完整验证。

## F · AI生成3D场景与空间资产

**本轮实际做**：
- 本地 `depth-anything/Depth-Anything-V2-Small-hf`：加载9.7s、CPU推理1.49s，960×540 depth（`depth_anything_v2_open.png`/npy）。
- 将深度做成160×90/14,400顶点的**2.5D relief OBJ**（`production/depth_to_relief.py`），用Blender Workbench从侧前角渲染预览（`depth_anything_v2_open_relief_preview.png`）。

**结果**：轮廓大致认出LUMA；但(1)只有正面一张浮雕，背面/顶帽下/内部全空；(2)机械臂变成模糊折线，无法分辨四段/五关节；(3)材质/UV/编辑对象/多视角都没有；(4)俯视/转过去即失真。**不能作为产品3D资产**。
**未验证**：NeRF/Gaussian Splatting/真实多视角重建/文生3D完整资产生成；本轮无可用工具/时间。下一步如果要用在MAICut：只用于**背景/远景/遮挡proxy**；产品主体继续原3D GLB。

## G · AI摄影、镜头语言与商业视觉设计

**实际证据**：
- 前轮Seedream/Seedance使用“产品摄影、85mm、softbox”“hero shot”等提示；输出有摄影感（材质、光池、DOP）但无精确焦距/机位可复现，且改产品几何。
- 本轮Blender：vertical FOV、DOF、相机弧线24帧成功；同一个GLB可复现镜头。
- MyBuild：只能orbit/预设focus/房间视角；无keyframe/相机导出/真正DOF；可当下3D展示但不宜当摄影机。
**结论**：AI适合**风格/构图参考、提案海报**；最终商业视觉需要3D相机与可控灯光。缺少独立盲评/设计专业评审，所以品牌/商业效果只是Harness自审。下一步做镜头脚本转bpy（可参数化）+同机位比较。

## H · 端到端AI视觉生产工作流

**实际管线（本轮）**：
`MyBuild加载Vena JSON（8.6–9.2s）→导入原LUMA（到mesh约25s全流程）→实际选/改/undo→clean GLB导出56.2s/22.97MB→Blender导入23.18s→局部65mesh→加HDRI/3灯/相机→960×540 Cycles 6.03s→PNG`。
另一条`Blender透明底→Pexels实拍→PIL合成`实际跑通但质量差；`DepthAnything→relief OBJ→Blender预览`实际跑通。
**能自动的部分**：本地脚本/CLI（Blender）和Playwright自动化（MyBuild）都能由Agent驱动，没额外人工点击；但依赖内部hook/DOM，不是稳定产品接口。
**不能自动/需人**：MyBuild无公共API；上游PLAN/需求解读没有验证；视觉QA要我们看图；没有自动结构指标；AI图片工具缺配置；没有可用端到端自动质量闸门。
**结论**：当前是“**Harness脚本串起若干可用工序**”，不是产品化工作流；最好的下一步是一个**语义场景→Blender→回执→QA**的有界流水线（见04/05）。

## 本轮新观察：AI/3D的互补性

- **最稳、真实感提升：3D lookdev（Blender）**——几何安全，但非AI；
- **最强摄影感但最不稳：Seedream/Seedance**——真实感、运动有亮点，结构/可复现不足；
- **AI可补的低风险部分：背景/环境概念、材质参考、2.5D depth**——仍要3D/实拍作真实结构；
- **最像未来：结构化3D真值（MyBuild语义+原GLB）→Blender保真渲染→AI用于参考/增强候选→自动结构QA筛选**，但这条完整链尚未全部通过。
