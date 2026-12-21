# EXPERIMENT-12 · Video Understanding & Director Intelligence

**2026-12-21 · 分支 `experiment-12-video-understanding-director-intelligence-20261221`**  
**状态：SELF_REVIEW_PASS（Harness 内部自审）**；HARNESS_REPORTED 待本轮 Workbench 发布。未付费、未改 main、未覆盖旧 DNA。

E11 已证明：CLIP 对展开台灯 4/6、折叠灯 2/6 误判；SmolVLM2 0/6 认出灯；CLIP 与 VLM 会一致错；必须允许拒答。E12 继承这些限制。

## 0. 本轮结论

**摄影/导演语义仍不可靠。** 用 CLIP 零样本对 15 个真实镜头（E04 25s / E04 15s / E06 S1）做「景别 / 镜头目的 / 光线 / 构图」分类：**景别准确率 33.3%、镜头目的 33.3%**（多数镜头无论实际都被判 medium shot）。所以 **CLIP 不应作为摄影/导演主路线**；它只可作带拒答的弱先验。

可以说的**进展**：
- 给出了一个按 Frame→Shot→Scene 分层的示例分析 JSON（E04 25s 的 6 镜），把 **CLIP 标签、参考镜头内容、置信度/p<0.5 需复核、未知项**分开记录；**没有把单帧描述拼成“视频理解”**。
- 完成了 **3 个客观缺陷的真实修改实验**（过暗、音频掉线、信箱黑边）＋ 沿用 E08 的 C→C2 亮度修订：针对 E10 校准样本重新测，**3/3 对应标记清除、无新标记**；并保留了 E08 亮度修订（+15.0%）。
- 继承了 E11 的 Ingest 修复候选（`preserveFullDuration`、`speechSegments`/`shots`分离，全量 529 tests + tsc 已验证）；**静音/无口播视频仍 NO_SPEECH 未修，视觉镜头仍未写入 Document**。
- 写了专业摄影/导演工作流到 Agent 能力的转化说明（`research/E12_PRO_WORKFLOW.md`），并标记哪些是可自动化的客观指标、哪些是模型推理、哪些需要人工/真实证据。

**明确未做到**：自动景别/构图/运镜/光线准确判断；镜头为什么这样拍；叙事结构自动解析；Director-Critic 完整闭环；多类型（8类）新验证。**本轮没有独立人工盲评或真实受众数据。**

## 1. 摄影智能实测（真实运行）

脚本 `production/e12_cinematography_clip.py`；模型 CLIP ViT-B/32（本地）；输入 15 个镜头中点帧（1024px）：

- E04 25s 6 镜：景别 0.50，目的 0.00
- E04 15s 5 镜：景别 0.40，目的 0.40
- E06 S1 4 镜：景别 0.00，目的 0.75
- **合计 15 镜：景别 33.3%、镜头目的 33.3%**（参考标签来自作者分镜记录，不是独立人工标注）。

CLIP 倾向把一切都判为 `medium shot` 与 `cool light`；光线/构图没有可用参考真值，不能算通过。结论：**CLIP 的摄影知识零样本不可靠**。需要换路线（如专门 VQA/大 VLM、接地模型、人工标签）。

## 2. 分层视频理解示例（E04 25s）

`qa/E12_example_analysis.json`：
- **Frame 层**：本轮只在每镜中点用 CLIP，占位；没有连续帧跟踪/动作/主体轨迹。
- **Shot 层**：6 镜（作者分镜边界 0/3.8/7.9/12.8/18/20.7/25），每镜记录 CLIP 景别/目的/光线/构图的前三候选 + p + `needs_review`；保留作者参考。**目的/景别准确率见上，不能当结论。**
- **Scene 层**：场景切分未实现，只有一个“dark studio product demo”场景候选（依据 E11 CLIP 场景标签 4/6；低置信）。
- **Narrative 层**：只有作者分镜引用（hook→展开→hero→折回→便携→落版），**不是自动叙事理解**。
- **ContentMethodology**：本轮未计算（需要字幕/口播与独立规则评估）；**PerformanceEvidence：无**。

`research/E12_PRO_WORKFLOW.md`：把专业团队 brief→概念→分镜→拍摄→审片→修改→交付的工作流整理成 Agent 可执行清单，同时标出客观可算/需模型推断/需人工的三层边界。

## 3. 修改实验（至少 3 个不同问题）

`qa/E12_revision_experiments.json`；基于 E10 校准集（E06 S1 为源，已知注入缺陷）：

| 问题 | 修改 | 修改前标记 | 修改后标记 | 结论 |
|---|---|---|---|---|
| too_dark | eq=brightness 0.35 / contrast 1.25 | ['too_dark'] | [] | 清除，无新标记 |
| audio_dropout | 用原始 E06 S1 音频替换掉线段 | ['audio_dropout'] | [] | 清除 |
| letterbox_bars | crop 1920:800+scale 1920:1080 | ['letterbox_bars'] | [] | 清除 |
| (沿用 E08) E07 C too_dark | brightness+saturation 提升 | 平均亮度 57.275 | 65.852（+15.0%） | 亮度改善，非审美证明 |

修改后视频在 `deliverables/E12_fix_*.mp4`。**边界**：这些是**注入缺陷的客观修复**，不是“有争议的创意决策”；没有人类/盲评，不能说明创作质量提高。未做叙事/节奏/镜头顺序修改。

## 4. 产品工程/E11 遗留

- E11 的 `src/ingest/timeline-preserve.ts`、`MAICUT_INGEST_TAIL_FIX=1`、`listDocs` 的 `speechSegments` 与 `shots` 分离仍在当前分支（E12 从 E11 头创建）。
- 依旧**没有**修复：静音/无口播视频仍被 `NO_SPEECH` 拒绝；视觉镜头未写入 Document；OCR/字幕位置/场景/事件未做。
- 未做新集成：本轮没把 CLIP 摄影标签写入 Document（避免把不可靠模型推断写成事实）。

## 5. 能力矩阵（E12 状态）

| 能力 | 状态 | 证据/边界 |
|---|---|---|
| E11 Ingest 片尾/时长修复候选 | **IMPLEMENTED_AND_VERIFIED**（继承） | 583→750帧；全量 529 tests + tsc |
| E11 speechSegments/shots 分离 | **IMPLEMENTED_AND_VERIFIED**（继承） | listDocs 测试通过 |
| 3 个客观缺陷修改闭环 | **IMPLEMENTED_AND_VERIFIED** | 3/3 标记清除、无新标记；基于E10注入缺陷样本 |
| 景别（CLIP 零样本） | **PARTIALLY_SUPPORTED / 不达标** | 15镜 33.3%；不能产品化 |
| 镜头目的（CLIP 零样本） | **PARTIALLY_SUPPORTED / 不达标** | 15镜 33.3% |
| 光照/构图标签 | **EXPERIMENTAL** | 有输出但无参考真值，CLIP 偏向 cool light |
| Frame→Shot→Scene 分层示例 | **EXPERIMENTAL** | 1条视频，6镜，仅 CLIP 标签+作者参考；scene未切分 |
| 多帧/时序（SmolVLM） | **EXPERIMENTAL** | E11 单次双帧；本轮未扩展 |
| 镜头运动/景别/焦距/构图自动判断 | **NOT_IMPLEMENTED** | E10 运镜仅合成标定；焦距未测 |
| Director-Critic 完整闭环 | **NOT_IMPLEMENTED** | 只有客观缺陷修订；无叙事/创意闭环 |
| 内容方法论自动匹配/真实效果 | **NOT_IMPLEMENTED** / 无 PerformanceEvidence | 不能声称已验证爆款 |
| 人类盲评/专业审美/真实受众 | **BLOCKED_BY_HUMAN_DECISION** | 未获得 |

## 6. 最终 14 问

1. **能真正理解完整视频吗？** **否**；只能给出分层的带不确定性的片段分析，语义可靠度低。
2. **能识别主体/动作/场景吗？** 主体（展开台灯）4/6；折叠2镜失败；场景4/6；**动作/跟踪未实现**。
3. **能识别镜头与场景关系吗？** 否；场景未切分，镜头关系只参考作者叙事。
4. **能判断景别/构图/运镜/光线吗？** 景别33%、目的33% 不合格；构图/光线无真值；运镜只有 E10 合成标定（真实镜头未验证）。
5. **能解释镜头为什么这样拍吗？** 否；只能提供带概率的候选 + 人工参考，不能当解释。
6. **能判断镜头是否完成创作任务吗？** 否；没有可靠任务判定；只有客观缺陷可判。
7. **能分析叙事结构/方法论吗？** 否（未自动）；作者分镜仅供参照；无效果数据。
8. **能指出具体画面/剪辑问题吗？** 仅限客观技术缺陷（亮度/音频/黑边）；无摄影/叙事创意判断。
9. **修改方案真的有效？** 对客观缺陷 3/3 有效（标记清除），无副作用标记；**对创意质量未证**。
10. **形成 Director-Critic-Revision 闭环了吗？** 仅客观缺陷级 mini-loop；创作级否。
11. **实际运行 vs 原型**：CLIP/ SmolVLM / moondream / 深度 / R8 / E11 修复已运行；摄影标签、scene、narrative 为原型。
12. **淘汰了哪些路线？** CLIP 摄影/景别标签（33%）、SmolVLM2-500M 单帧主体（0/6）、moondream2（慢+错）等（E11/E12 证据）。
13. **哪些方法论转成 Agent 能力？** 工作流清单/客观指标/审片检查表可；审美/叙事/商业判断仍需人。
14. **与成熟制作团队差距？** 主体/场景/景别/运镜/叙事/创意诊断/盲评/真实表现数据全缺；当前仅客观测量 + 小范围缺陷修复。

## 7. 文件

- `qa/E12_cinematography_clip.json`、`qa/E12_example_analysis.json`、`qa/E12_revision_experiments.json`
- `deliverables/E12_fix_too_dark_6s.mp4`、`E12_fix_audio_dropout_6s.mp4`、`E12_fix_letterbox_6s.mp4`
- `research/E12_PRO_WORKFLOW.md`
- 继承：E10 `qa/E10_intel_records.json`、E11 `qa/E11_vision_summary.json` 等
