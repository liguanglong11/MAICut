# E06 · 把专业方法转成 Agent 可执行的能力

## 1. 目标结构（不是一张总打分表）

Agent的能力必须产生**行动**：Brief→概念→可视方向→shot list→制作→诊断→修改→复验→交付。每个阶段含结构化输入/输出、可解释理由和**不得声称**边界。

| Agent角色 | 输入→输出 | 可检查产物 |
|---|---|---|
| Creative Strategist | brief→concept(s) | 商业目标/受众/信息/必须避免；多个概念（非一套模板） |
| Art Director | concept→look spec | 色板、光比意图、材质重点、构图/负空间、禁项；引用依据级别 |
| Cinematographer | look→shot design | 景别、焦段意图、相机位置/运动/起止、时长、目的 |
| Director/Producer | shot→plan | 镜头顺序、依赖、素材、预算/时间、风险 |
| Scene/Fusion | scene+GLB→comp | 透视/尺度/光方向/接触影/遮挡的输入假设与验算；保留原mesh |
| Editor | shots→cut | 节奏/转场/音频、时长；版本 |
| Critic/QA | output→diagnosis→fix | D-I-A-C-V：问题、原因、依据、候选修正、A/B验证 |
| Archivist | all→evidence | hash/版本/源素材/成本/失败；不能覆盖历史 |

## 2. 可执行 schema（实际字段）

见 `production/e6_capabilities.json`（本轮用）。关键字段：

- **brief**：business_goal, audience, key_message, tone, must_keep, must_avoid, channel, duration_target。
- **concept**：name, promise, visual_premise, editorial_rhythm, color_light_strategy, success_signals, what_would_falsify。
- **shot**：id, purpose, audience_takeaway, subject_size, lens_intent, composition, camera_position/move, speed_easing, start_state, end_state, duration_s, lighting, material_focus, transition, source_asset, geometry_policy。
- **diagnosis**：finding, evidence, likely_cause, principle, candidate_fixes[{desc,cost,predicted_effect}], chosen_fix, before_after, verdict。
- **evaluation**：technical_metrics, goal_fit_notes, agent_self_review, external_review(optional), blind_review(absent), limits。

**重要区分**：
- `lens_intent` ≠ 实测EXIF；`composition` 可操作性字段而不是“好”“高级”这类标签；
- `geometry_policy`必须能落到“原mesh/ hash不变/不得AI重绘产品”；
- `success_signals`要能观察；`what_would_falsify`允许被证据推翻。

## 3. 本轮规则集（把方法论变成选择）

| 条件（从brief） | 选择的执行规则（H假设） | 不用/避免 |
|---|---|---|
| 严格产品保真 | 源GLB透明渲染；AI只做环境；源hash锁定 | AI整图重绘/直接Seedance |
| 目标“安静/高级/品牌” | 慢、长镜、低饱和、留白、右侧窗光与深绿/暖铜统一 | 快切、密集文案、炫光 |
| 目标“机械/工业” | 细节特写、较硬对比、冷灰、关节/结构动线、短促切 | 软萌画面、过度滤镜 |
| 目标“家居/生活方式” | 室内环境+产品比例/位置关系，温度高一点 | 只讲产品参数、脱离空间 |
| 画面问题“柱边拉伸” | 减小平移/视差幅度；限制2.5D为淡推镜；不改产品GLB | 加大视差冒充3D |
| 镜头衔接 | 人/物的视线/运动方向或形状匹配；给1.2s+读形时间 | 连续无动机闪切 |
| 评价 | 先客观/结构，再brief匹配，再主观；缺盲评如实 | 用Agent高分当证明 |

这些规则来源于 `01_PROFESSIONAL_METHODS.md` 的P/C，只是Harness执行化的H；不能把它们当行业标准。

## 4. 本轮诊断闭环使用的字段（实际会写）

`finding`：例如 “S2 2.5D推镜在柱子/玻璃边缘产生弹性变形”。
`evidence`：基线 K=0.055, lateral=5px，边缘最大采样位移约26px—机器参数；目视边缘弯曲。
`cause`：单目深度+全局2D warp在深度不连续处错位。
`principle`：H：空间展示首要真实/稳定，运镜应为叙事服务而非炫技（不是规范条文）。
`fixes`：A减K到0.020/lateral1.5；B只做不动/2D慢推；C升级真正多视角3D（成本高，暂不能）。
`chosen`：A，保留环境推镜但更克制。
`verification`：同图/同帧数生成，前后contact对比；我自评；**无外部验证**。

## 5. 外部工具/技术选择（非默认）

本轮坚持：原GLB → Blender（Cycles/阴影） / 图像背景 → Seedream / 深度→DepthAnything / 装配→FFmpeg+Pillow/Harness脚本。
这不是“预设谁唯一”；它基于E05实证：Blender能保形、Seedream可生成好背景、2D 2.5D只能animatic。新4D/视频模型见E06报告；未验证不写成能力。
下一阶段应为Agent工具选择器：输入成本/可用性/约束→选路线→记录why→如果失败返回替代（例如2.5D→纯3D；GUI→本地）。

## 6. 成功/失败判据

- **技术**：时长/帧/decode/black/hash/源mesh结构。
- **Brief fit**：每条shot有目的；成片是否表达该信息；有反例就降级。
- **审美**：这轮只有Harness自评和一个before/after；不得声称“已具备专业审美”；
- **Agent**：能否选择并说明决定、发现问题并修改、复测有效、失败能停。
  成功不是“一次不错”，而是“有计划/可解释/可复现/可纠正，并正确承认不知道”。
