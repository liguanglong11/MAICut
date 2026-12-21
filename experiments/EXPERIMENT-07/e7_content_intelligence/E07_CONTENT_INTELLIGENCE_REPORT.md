# E07 · Content Intelligence：Video DNA × 爆款方法论融合与验证

**2026-12-21 · 分支 `experiment-07-content-intelligence-20261221`**  
**状态：SELF_REVIEW_PASS（Harness内部；交付/证据/局限自审）**；非独立验证，非商业效果证明。原DNA未改、main未改、无付费。  
**前序**：[E07专项审计](../../../audits/20261221_video_dna_archaeology/AUDIT_REPORT.md)（旧DNA审计）、E06专业创意实验。  
**本轮真实验证对象**：LUMA 折叠台灯，同一产品/同一素材/同一6.0s/同一1920×1080/24fps/同一声音motif：路线A、B、C。

## 1. 历史方法论恢复（有原始参照，不是重写）

旧资产 `~/Coze/Drive/砚坪乐脚本`：**85文件、约1.43MB**（本轮 `ls|wc` 仅当前16个顶层文件 + 子目录；85/1.43MB沿用P0.5-02审计的清单计数，未重算）。已核实：

- **八步流程**（methodology.html/build_method.py）：①先判赛道（考核指标）②拆对标（只抄结构）③定骨架（秒数锁死）④排结构位（每镜服务哪个数据）⑤写文案（骨架+变量+三套）⑥拆素材（编码+2–3倍余量+钩子单独拍）⑦定末镜（情绪+执行意图：大字心里话+小字动作）⑧自检与迭代（7条+留存曲线）。
- **7结构位×3公式=21**：钩子（未闭环/模式打断/数字前置）、兑现（品类直给/承诺回扣/排除法）、证据（数字替换/可复现动作/反差细节）、爽点（物理变化/声音先行/时间拉伸）、呼吸（换景不换题/单一运动/声音留白）、代入（空位法/第二人称/指定对象）、动作（情绪+动作/执行意图/指定对象）。`tdSystem`顺序：钩子→兑现→证据→爽点→呼吸→代入→动作。注意：旧表有1行“期待”不入7位（A2第5镜），是旧记录冲突，未擅自改。
- **K1–K7钩子**：反常识断言、身份圈人、数字承诺、痛点直击、悬念留白、画面冲击、指令式。带“戳哪种心理/文案模板/首帧画面H编码/0–0.3s音效/用哪个线/现成例子”。四条硬规则：首帧0.5s内有动作、静音能看懂、0–0.3s实录音效、承诺5–8镜内兑现；7条发布前自检。
- **10条tdSystem拆片硬规则**：七拍；judge分层（只有刻意设计才进transferable）；归因三层（平台红利/账号/达人不可算内容功劳）；不编数据；copy formula用{v}；原片时长单独算；>60s拆8–14段；没画面只能推断；新脚本7–9镜/总长=target/每镜1–6s；look/画面证据只写看到的（未核）。
- **9模板 A1–C3，共69镜**：A1满桌展示型22s/8镜；A2生火全过程24s/8镜；A3城vs山20s/7镜；B1空间+8玩法24s/8镜；B2一天时间轴26s/9镜；B3人均拆解20s/7镜；C1颂钵静心20s/7镜；C2非遗手作20s/7镜；C3一天的光22s/8镜。主读A1逐镜（8镜22s）确认结构位、字幕、旁白、音效、素材命名。**时长冲突**：workbench constraints只允许20/22/26，但A2/B1模板24s → 套用会被`fitTotal`改时长；不能直接照搬。
- **19类素材规格** V01–V11+H01–H08；**84基础文案**（4品类×7位×3，其中83唯一）；**207文案变体**（9模板×69镜×3，是“模板镜文案变体”，不是84的重复行，不能合并不数）；另有30钩子文案、24 CTA等（P0.5-02逐表核过）。
- **六函数核验**：见前审计 `AUDIT_REPORT.md §2`。`fitTotal`为按比例round+±1调平到目标（限制1–maxDur）；**不可直接照搬**：真实TTS/ASR时长决定镜头边界，不能用缩放文案时长去覆盖实测语音。本轮新视频均保持ASR声源/口播为王的间隙：B/C只做音乐/字幕，无新增对白时长。

**可继承：** 七拍、钩子机制与硬规则、结构位公式/边界、模板与素材规格、方法论的“须带依据/适用条件”。**不宜直搬：**旧浏览器JS（buildScript/applyTemplate等无typed schema）、`fitTotal`、旧“公式=事实”的写死做法；应转成typed compiler/约束求解+可用性验证。

## 2. 111条旧 DNA 的质量与可用性

来源：`~/Coze/Drive/AI导演渲染服务/03_拆片/`，`dna_*.json`。

- 111文件（含备份/候选）；95唯一source；**7个source重复**（含8次source='douyin'的空/聚合占位、7个source重复值包括小杰AIGC等）；**105/111唯一id**（6重复）；45个文件名含`.v1.json`；`schema_version`：无95、2=9、dna-v2=5、norm-v1=2；README说24条现役，本轮未取得索引映射→**不把24当核验数**。
- 字段覆盖已审：scenes/cuts 91、key_frames90、color94、audio BPM94/beats84/integrated_lufs89、semantic.hook_type71、aesthetic_kernel58、reusable_recipes58、layers50、分镜层33。**v2字段只有9文件显式**。完整性/版本混杂→需要“可用样本”而非全部当有效。
- 旧 `analyze.py` v1.3.2 流程链（probe→scenedetect→color→audio→ASR→pixel/production→VLM/LLM semantic）与数据一致。**旧管线本轮未能重跑**：依赖旧 `/Coze`、`/root/whisper_models`、VLM secret；旧source视频多已不在（如 `dna_93c...` source `/tmp/t45/...`不存在）。因此没有同源旧/新准确率A/B；不宣称旧结果被独立验证。
- **可复用性结论**：111数据可做“研究线索/prior evidence/候选配方”，不能直接当ground truth。需只读快照+typed adapter；缺时间锚/置信度的文本字段要标注inferred。
- 本轮C路线选真实参考 `dna_qingshu_oppofindn5_40.v1.json`（`arc:product_showcase`, hook:直接展示, moves: 大字冲击/CTA收尾/安全提示, new_move_candidate: 仪式道具开箱, new_look_candidate: 暗夜复古开箱）——它partial/旧v1，字段不全，**只用可见的creative moves，不把缺失字段编出来**。

## 3. 四类知识融合（不做一个大JSON）

A **ContentMethodology**：可复用规则/公式/适用条件/反例（7位21公式、K1–K7、0.5s实录音效、gate等），来源+版本+适用边界+verified_level。
B **VideoDNA**：对某条真实视频的观察（scenes/cuts/keyframes/color/audio/text/visual/semantic/layers/motion），有timecode/evidence强度/方法字段，保留原DNA（v1/v2）原样与映射。
C **CreativeDNA**：从DNA提取的“可迁移方法卡”：任务（hook/证据/呼吸/CTA）→模式（例：大字冲击/仪式道具开箱）→what/how/when→applies_when/breaks_when→evidence→confidence→非直接复制项。不是对事实的重述。
D **PerformanceEvidence**：曝光/完播/互动/转化/账号/投放/来源/时间/可信度——**本轮没有真实效果数据**，因此全部结论是“创作假设/workshop validated”，不是“爆款规律已验证”。任何“已验证规律”必须另有数据证据。

**连接**：ContentMethodology→查询/匹配→CreativeDNA候选→对VideoDNA observations求证据→ContentBrief→Script→ShotPlan→Document；反向用PerformanceEvidence检验CreativeDNA，更新version与reason。不要把方法论直接写进渲染Document；Document只接Script/ShotPlan snapshot。

## 4. 实际创作实验（A/B/C，同条件）

**同产品 LUMA；素材为E04/E05/E06原GLB/原LUMA图与3D baseline、同space/home/detail资产；同6.000s；1920×1080/24fps/144f；H264/AAC；同原ambient music（+12dB）。** 设计由Harness完成，人工标注/写词是Harness内部，不是盲评。差异为方法/结构选择；不能当严格因果/受众实验。

| | A 通用方法 | B 历史方法论 | C B + 参考DNA |
|---|---|---|---|
| 文件 | [E07_A...6s](deliverables/E07_A_general_method_6s.mp4) | [E07_B...6s](deliverables/E07_B_viral_methodology_6s.mp4) | [E07_C...6s](deliverables/E07_C_methodology_plus_dna_6s.mp4) |
| 来源/结构 | 沿用E06 S1 PRO：hero→shade→base→title（4镜，无历史模板） | 重建7结构位：夜长钩子→一盏灯→灯罩细节→底座规格→空间呼吸→室内代入→“今晚先开灯”CTA（7拍） | 参考qingshu moves：先别开灯（大字冲击）→暗夜hero→E04 3D展开(仪式道具开箱)→底座规格→空间→评论区留灯(CTA)；暗夜复古grade（6段） |
| 时长/镜 | 6.0s/4镜 | 6.0s/7镜 | 6.0s/6段 |
| 主观（Harness自评非盲评） | 优雅、产品细节清楚；开头没有强钩子/CTA | 结构最清晰、有开头钩子+末镜行动；但7镜在6s内偏快 | 开头冲击最强、最像“短视频转化”；风格被压暗，产品真实质感低于A |
| 制作时间/返工 | 沿用前轮，制作时间不可同口径（前轮工具链） | 本轮写脚本1次成功（fade语法小修后整批<3min；单条约≤1min估计） | 同批同脚本；参考DNA匹配/词/版式人工介入 |

**结论（诚实）**：在同条件、Harness自评下，**B/C让“为什么这样拍/每镜服务什么”更可解释**，B/C开头与末镜行动更明确，C比B更像有冲击的短视频；A视觉最稳。**没有盲评、没有真人观众、没有完播/转化数据**，所以不能证明B/C商业效果更好，也不能证明“历史方法论因果优于通用方法”。A的时长/素材更早制作，制作时间不可严格比。

## 5. 三类参考任务（真实参考）与本轮产出边界

本轮完整做成了1组A/B/C产品片。另外两类我们做了真实参考资产分析，但**未能生产新的对照成片**（时间/旧管线限制）：
1. **产品广告参考**：E04 LUMA 25s（6镜，6句旁白，已有故事板）；实际ingest测试：7句/201 但时间线19.433s；无旧自动DNA。
2. **商业空间/品牌**：E04 44.13s品牌/技术证据片；当前ingest 422 NO_SPEECH；无旧自动DNA；可作为手工参考卡，未产出新片。
3. **抖音/小红书内容**：真实旧DNA `dna_93c7db0f48.json`（132.78s，67镜，product_showcase/暖色生活/直接展示/无CTA，typography/3 recipe完整）可作为方法论参考。未生成新片。

**这仍不足于完成“三类各自新成片”的原始要求**；应在后续补2类C路线并做对照，不把分析冒充创作。当前只完整验证1类A/B/C。

## 6. 新工具/技术（未实测 vs 资料/推测）

- **本轮实测**：旧DNA源文件/结构/覆盖（数据审计）；当前 `/api/ingest/video` ASR ingest；旧`/template/learn` external ASR不可用；无外部视频理解模型新测试。
- **仅资料/理论候选（未实测）**：多模态视频理解模型（Qwen-VL/Gemini类）、视频镜头切分（PySceneDetect/TransNet类）、光流/相机运动估计、OCR/字幕、BGM节拍/情绪、CLIP视频embedding、场景图/叙事分割。
- **当前无法用**：旧Coze线上 workflow/VLM密钥；旧analyze路径；付费模型。**不以榜单代替实测**；下一步应建立固定3参考/同源标注+成本/稳定性矩阵再选型。

## 7. 架构与下一步（实际结果驱动）

**不新建巨大架构。**建议最小可行链条：

`ContentMethodology(rule/version/边界) + VideoDNA(observed,timecode,provenance/confidence) -> CreativeDNA(method cards) -> ContentBrief -> Script -> ContentShotPlan -> Document(只读快照) -> Production`
旁路 `PerformanceEvidence` 反哺，**没数据不得升级验证等级**。

类型（与Document分离）：
- ContentMethodology{id,version,rule,applicability,source,verified_level,conflicts}
- VideoDNA{id,source/video_hash,duration,time_anchors[],observations,layers[],inferences[],confidence,legacy_raw_ref}
- CreativeDNA{id,method,applies_when,breaks_when,evidence_dna_ids,confidence,reuse_rights}
- ContentTemplate{template_id,shots[{role,dur,pictorial_need,copy_slots}],source}（模板不改Document）
- ContentVariant / AssetSpec / ContentBrief / Script / ContentShotPlan
- PerformanceEvidence{source,metrics,time,account,promo,credibility}

**P0（先修）**：当前ingest尾截/把ASR句当镜头（E07 AUDIT已证）；保留旧DNA原件与只读import；人工/自动 provenance边界。
**P1**：恢复客观观察层（镜头切点、关键帧、color、BPM/beats/loudness、ASR/OCR、制作法），用当前已成功ASR路径+本地算法；测3参考。
**P2**：typed adaptor（ContentMethodology/CreativeDNA/VideoDNA），用旧DNA+旧方法论+新实验回填。
**P3**：Director-Critic/扩展镜头语言、效果数据证明。**不要先买大模型**；先做可控低成本的baseline。

## 8. 最终12问
1. 旧方法论包含八步、7位21公式、K1–K7、10拆片规则、9模板69镜、19素材规格、84基础文案、207变体、六函数；本轮核实计数来自旧源/xlsx/审计，不重写。  
2. 111 DNA可作研究线索/prior，版本混杂；95唯一source、7重复、105唯一id、v2只有9显式；不能全当有效样本。  
3. 旧系统优势=丰富维度/真实产物/方法论；不足=数据版本混杂、VLM自由文本、无统一confidence/可行执行；当前系统优势=真实ASR→document；不足=无视觉/DNA、时间线丢尾、主UI demo。  
4. 当前 MAICut 缺：旧DNA结构化分析、镜头/声音/视觉语义、DNA→方法→script→shotplan反馈闭环、性能证据。  
5. DNA如何解释方法：fact/observation→匹配ContentMethodology规则→CreativeDNA带scope→引证据(时间锚/置信)→不把匹配当因果。  
6. 新规律发现：对未覆盖的moves/new_move_candidates/异常高表现做反例/假设池，固定验证方案，不直接写方法。  
7. 判断真有效vs事后解释：预注册假设、同条件对照、盲评、真实完播/留存/互动/转化/重复；记录失败；未数据=假设。  
8. 共同指导：Brief→筛方法论/CreativeDNA→ContentShotPlan→Script→Document→Production；每步有source/time/confidence；Critic可回退。  
9. A/B/C实际结果：均6s同素材。B/C开头钩子/末镜CTA更明确；C开头冲击最强/更像短视频转化但画面更暗；A视觉最稳；Harness自评非盲评，无商业数据。  
10. 新技术：候选多在资料层未实测；优先本地客观指标+镜头/音频/视觉embedding复现，再用小样本评测；旧线上模型不可用。  
11. 下一步最值得：**恢复可验证观察层 + typed CreativeDNA + Director-Critic**；不是先写大架构/买模型。  
12. 持续学习：只读原始DNA→typed adaptor→方法匹配→生成/实际制作→PerformanceEvidence→回写新的version（保留旧版与失败原因），循环。

## 9. 局限

只有1组A/B/C新片；未完成三类各新片；无盲评/用户/表现数据；旧分析管线未重跑；旧DNA无ground truth；C参考DNA字段partial/v1；A来自前轮不同制作时间/工具链；本轮没有新模型测试；人工/Harness参与高。**不能把Harness自审定级为已证明爆款规律。**
