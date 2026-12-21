# 01 · EXPERIMENT-06 专业创意智能与自主电影化生产 · 研究报告
> **最终状态：SELF_REVIEW_PASS（Harness内部，交付/证据/执行自审）；能力/专业审美结论 NOT PROVEN；无盲评/专业评审（NOT OBTAINED）；E04 UNRESOLVED。**

**2026-12-21 09:35–09:50（Asia/Shanghai）· Harness-only R&D · 不发布 · 无付费 · 未改main/产品架构**
**继承**：EXPERIMENT-04/05 的正式状态与证据保留；E04自审UNRESOLVED。本轮是E06新建实验，不覆写旧结论。

## 0. 先给结果

本轮把专业方法论做成了**可执行的结构**（brief→concept→光色/look→shot→制作→诊断→再验证），并用同一批E05 LUMA资产实际做了：

- **四个基础版本（E05）**：S1产品广告3.0s、S2商业空间2.5s、S3家具家居2.0s、S4动态产品2.0s；
- **四个方法论专业版本（E06新剪/新调色/新节奏/新标题/原创配乐）**：6.0s、3.5s、2.5s、5.0s；
- **同一产品的另一创意方向**「Built to Bend」6.0s；第三方向「A Room, Slowed Down」落在S3 PRO中；
- **19.0s综合版**：空间→Quiet Focus→动态→家居的完整内部综合样片；
- **一次审美诊断→修改→再验证**：S2空间2.5D的柱/玻璃变形，将视差参数K=.055/lateral5px降到K=.018/lateral1.2px（最大水平采样位移约31.4→9.8px），重做3.5s版本。

**能说的进步**：结构化的brief/shot purpose、镜头节奏、标题/留白、材质细节、音轨和一致调色使成片比E05基础剪辑更有“目的/完成度”；这是本轮最有实质的实验。

**不能说的进步**：**没有证明**“Agent已经达到专业审美/商业导演水平”，也没有盲评、专业人评、外部模型评价；没有实现自动理解背景/自动相机光照/自动泛化；本轮没有新的AI生成调用，素材是E05的；所有主观分都是Harness自评。对照只能说明“我们按方法做了有差异的版本”，不能证明因果上的专业提升。

## 1. 专业方法论研究（详见 `research/01_PROFESSIONAL_METHODS.md`）

证据分层：
- **P** 专业/技术参考：StudioBinder 的广告制作流程摘要（brief须定义objective/audience/message/tone，按brief评效）；StudioBinder三点布光（key/fill/back各自作用）；Kodak摄影术语（焦距/视角）；Adobe色彩关系；[StudioBinder广告流程](https://www.studiobinder.com/blog/advertising-video-production/)、[三点布光](https://www.studiobinder.com/blog/three-point-lighting-setup/)、[Kodak Glossary](http://wwwca.kodak.com/global/en/consumer/products/techInfo/aa9/aa9.pdf)、[Adobe色彩](https://www.adobe.com/creativecloud/video/hub/features/why-use-orange-teal-grading.html)。
- **C** 案例/从业经验：Manfrotto复刻Apple产品片教程中的hero/detail/live三镜头类型、黑卡/柔光布控反射等；[Manfrotto教程](https://www.manfrotto.com/global-zh/stories/how-to-shoot-cinematic-videos-secrets-from-the-best-in-class/)。还参考《The 30-Second Storyteller》目录中的treatment/shot list/beats/shooting board/pack shot等流程（书目级，没读全书）。[WorldCat](https://search.worldcat.org/zh-cn/title/The-30-second-storyteller-:-the-art-and-business-of-directing-commercials/oclc/567916094)
- **H** Harness执行假设：例如“Quiet Focus用低饱和、慢推、留白”“Built to Bend用冷灰高对比、拆解结构、短切”“家居用室内上下文+暖色”；这些是经P/C启发后的可试验规则，不是行业标准。
- **U** 未验证：AI全自动审美/受众效果/多数新模型能力。

**研究结论**：可转化的不是“漂亮词汇”，而是①brief中的商业目标与禁项；②光色的具体角色（key/fill/rim、主光方向、色温/对比）；③shot purpose+景别+镜头意图+起止状态+运动目的；④剪辑节奏/衔接动机；⑤按brief而非单一分数评价；⑥诊断—修改—再验证。

## 2. 能力设计（详见 `research/02_AGENT_CAPABILITY_DESIGN.md` 与 `production/e6_capabilities.json`）

- 角色：Strategist / Art Director / Cinematographer / Director-Producer / Scene-Fusion / Editor / Critic-QA / Archivist；
- 结构化schema：brief、concept、shot、diagnosis、evaluation；
- 用 `lens_intent`与实测/推断分开，避免拿prompt里“50mm”冒充EXIF；
- `geometry_policy`落到“原GLB/源hash、AI仅环境”；专业外观不能牺牲产品保真；
- 评价拆成：客观技术、Agent自评、外部模型、专业人评、盲评；**本轮后两者=无/未取得**；
- 规则是Harness写的执行化规则，**不是已经自运行的通用Agent**。

## 3. 四类商业场景：基础 vs 专业版

**共同素材**：E05的Seedream棚背景/空间背景、原LUMA GLB的3D层（B主图）、E05 C转台帧、MyBuild室内截图。**同样内容/同一产品**；E06未新增图像生成；新做的是重剪、节奏、镜头、标题、调色、音轨、构图。

| 场景 | 基础版（E05） | E06专业版 | 方法论差异（H） | 自评（非牌标准） |
|---|---|---|---|---|
| 1产品广告 | [3.0s/72f，hero push→detail，无标题/音轨](evidence/baseline/BASE_S1_product_ad_3s.mp4) | [**Quiet Focus 6.0s/144f**](deliverables/E06_S1_PRO_QuietFocus_6s.mp4) | 4镜：hero eased push→灯罩边细节→底座旋钮细节→带留白的标题hero；低饱和暖调；原声pad/稀疏bell；标题“LUMA / FOLD THE LIGHT.” | 结构/节奏/品牌完成度↑；但视觉真实性提升是有限的（图像素材相同）。主观4/5 vs base3/5 |
| 2商业空间 | [2.5s/60f，2.5D推镜 K=.055/lateral5](evidence/baseline/BASE_S2_space_2p5s.mp4) | [**A Room, In No Hurry 3.5s/84f**](deliverables/E06_S2_PRO_SpaceUnhurried_3p5s.mp4) | K/.018/lateral1.2减拉伸；eased宽景push→木梁/天窗细节cut；更暖/克制的grade；标题；音轨 | 边缘扭曲↓（参数及自评）；仍有单目深度误差；只animatic |
| 3家具家居 | [2.0s/48f，MyBuild室内单镜push](evidence/baseline/BASE_S3_home_2s.mp4) | [**A Room, Slowed Down 2.5s/60f**](deliverables/E06_S3_PRO_RoomSlow_2p5s.mp4) | 室内room→灯罩/底座细节；轻暖grade；标题“LUMA / A PLACE TO BEGIN.”；原声 | 结构/阅读层次↑；原始实时CG/灯罩瑕疵仍在，不能商业级 |
| 4动态产品 | [2.0s/48f，±8°往返、静背景](evidence/baseline/BASE_S4_dynamic_2s.mp4) | [**In Balance 5.0s/120f**](deliverables/E06_S4_PRO_DynamicBalance_5s.mp4) | hero 22f→eased 65f（把24转台关键帧用ease映射+frame blend）→detail33f；标题；音轨；速度缓入缓出 | 节奏更完整、镜头目的更清楚；±8°角度小、静背景、原转台素材不足；不能算全多角度 |

**同产品另一创意方向：Built to Bend** — [6.0s/144f](deliverables/E06_CONCEPT_BuiltToBend_6s.mp4)。用途：设计/机构爱好者；冷灰、高对比、黑色/衬线大字“FOUR LINKS. FIVE JOINTS. ONE MOTION.”，E04原3D baseline unfold（4s），结尾“LUMA / BUILT TO BEND.”。与Quiet Focus是不同brief/look/节奏，不是同模板换文案。第三方向见 §5。

### 综合版

[**E06_COMPREHENSIVE_QuietLight_18s.mp4**](deliverables/E06_COMPREHENSIVE_QuietLight_18s.mp4)：19.0s/456f，1920×1080/24fps，AAC。顺序：intro→S2空间→S1 Quiet Focus→S4动态→S3家居→end title。**这是内部综合样片**，不是商业发布，也不是单一连续叙事广告；它展示四类能力/素材在同一品牌语气下的编排。

## 4. 审美诊断 → 修改 → 再验证（实际实验）

- **Finding**：S2的2.5D推镜在柱子/玻璃边缘“弹性弯曲”，不符合建筑摄影对直线/空间真实感的目标。
- **Evidence**：baseline K=.055, lateral=5px；理论最大水平采样位移≈31.4px；修正 K=.018, lateral=1.2px≈9.8px。before/after帧：`qa/diag/e6_s2_before_after.jpg`。
- **Cause**：单目深度+全局2D warp在深度不连续处不准确；不是相机真实轨迹。
- **Principle**：H（有C/P支持但非硬法则）：建筑空间镜头需先稳结构/直线，运动服务空间阅读；炫视差会损害可信度。
- **Candidates**：A降低视差参数（成本低，保留轻微推镜）→采用；B用真多视角3D（没有现成素材，成本高）；C不动/静止（更稳但失去视频目的）。
- **执行**：用A重做S2 PRO：宽景eased push48f→木梁/天窗detail36f，标题/音轨。
- **结果**：自评可见柱/玻璃弯曲明显减轻；**仍有残留变形，无光流/直线检测客观量化、无盲评**；只能判 **LIKELY IMPROVED（自评）+非验证通过**。这是本轮唯一明确“诊断→修改”的闭环实验。
- **失败/坑**：初次编码把每镜都强制黑场淡出，使montage像幻灯片；重编码去除分镜级fade，只保留片头片尾。音频第一版−34.8LUFS，+12dB到−22.8 LUFS。这些是真实返工，不是最终质量。

## 5. 同一个LUMA的不同商业目标

(详见 `research/03_CREATIVE_DIRECTIONS.md`)

1. **Quiet Focus**（品牌/设计感，平静、留白、慢；S1 PRO + COMP）
2. **Built to Bend**（机构设计/mechanism；冷、硬、高对比、3D结构展开、短；CONCEPT）
3. **A Room, Slowed Down**（家居/生活方式；暖、室内上下文、room→detail；S3 PRO）

三者的受众、信息、视觉暗号、节奏与镜头顺序不同；都是同一LUMA源资产（无改几何；S3来自E05 MyBuild内景）。**没有受众测试**，不能说对哪类消费者更有效。

## 6. Scene & 3D Fusion（继承E05，非自动场景理解）

- E05结果被用作基线：Seedream空棚+原GLB透明3D层+右窗光/shadow catcher→B hero。E06没有新引入“自动相机估计、自动摆放/尺度、HDRI反演”；这些**仍是手选**。
- 本轮没有测更多环境/更多产品泛化；不能称“已可自动泛化”。
- 专业版只对现有B hero/space/室内素材作摄影/剪辑/调色处理；没有让AI改产品几何。
- **科学诚实的结论**：E05的融合路线仍是一个有价值的“保真混合”方法，但“自动理解→自动匹配”仍是未实现的下一阶段（见最终问题5）。

## 7. 最终必须回答的问题

1. **Agent是否真正表现出比普通工具调用更好的审美能力？**
   **未能证明。** 我们实际生成了结构化brief/shot/purpose、有意的节奏/留白/标题/调色/声轨，产出较E05基础剪辑更有“导演意图”的版本；但无盲评、专业评审、外部评分，且有基线/素材差异，不能证明“比普通调用更专业”。这是可验证的下一命题。
2. **是否能够自主设计有目的的镜头和运镜？**
   **有限地是（本轮任务内）**：shot_script把目的/景别/时长/运动与easing写成执行，并成功渲染（S1四镜、S2三镜、S4三段）。但规划由Harness手写规则/代码，非通用自主规划器，未验证新任务。
3. **能否针对不同商业目标设计不同视频？**
   **已实际做出两个不同方向（Quiet Focus、Built to Bend）+第三方向落地到S3家居版**；差异在布局/节奏/色彩/标题/镜头目的。是否真正对目标受众有效未验证。
4. **能否发现并修正画面中的审美问题？**
   **有限**：S2诊断出2.5D拉伸→减参数重做，有前后帧、参数、自评；修改闭环真实，但改善自评、无盲测、非线性客观指标。失败尝试/重编码返工也保留。
5. **E05融合路线是否可推广到更多环境和产品？**
   **未验证。** E06复用了E05一个环境/一个产品，没有新增环境/产品泛化实验；不能从单例声称通用。下一步需3个背景×2材质/产品，自动匹配失败率。
6. **哪些能力已验证，哪些仍是概念？**
   已验证：素材/原GLB hash、视频真实输出、timing/解码/时长、脚本化逐帧编辑/调色/音频、S2参数修复、结构化shot配置、不同剪辑making-of；自评证据。
   概念：专业审美可迁移、自动镜头规划、自动审美评分、自动相机/光照匹配、4D/AI电影化、商业有效性。
7. **当前最值得继续投资的能力？**
   以**Director/Critic loop**为核心：brief→有目的的镜头→可观察的对照→诊断→局部重做+验证（如S2）；以及**可证明的评估（盲评/专业评/对照实验）**；不要先堆更多模型或运镜模板。
8. **离真正自主完成专业商业视频还差什么？**
   缺：①业务/受众→概念的可靠策略；②真正的自动摄影/场景匹配（相机、尺度、光、遮挡、反射）；③专业评价/benchmark（盲评、专家、商业指标）；④跨镜头叙事/声音/品牌；⑤多视角一致的动态环境/产品；⑥工具选择的稳定性和成本控制；⑦“有意图的审美”被独立验证。本轮只在这些能力里验证了少数工程环节与一个自我修复样例。

## 8. 评价/成本（详见02）

- 新生成素材：**无**（本轮用E05已有资产）；无外部API、无付费、无新图/视频模型调用。
- 视频制作：all 1920×1080/24fps，共6条E06作品（4 PRO+概念+综合）都有音轨（生成pad，−22.8 LUFS）。
- 制作脚本总153.2s；重剪/音轨/响度重混另约1–2分钟；Agent整轮约15分钟（含研究/写作/复看）。
- 对照：4×baseline(E05) vs 4×PRO(E06) + alt concept + comp。
- 无人工介入；自动化程度=脚本化后期/音轨/编码，**不是全自动策划/审片**。
- 平均观看主观分：见02；只在Harness内部有效，不能当独立证据。
