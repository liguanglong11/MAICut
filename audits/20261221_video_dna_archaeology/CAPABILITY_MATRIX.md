# 拆片助手 / Video DNA 能力矩阵

状态只用任务规定的7类：**PRESERVED / PARTIALLY_PRESERVED / LOST_IN_MIGRATION / NOT_IMPLEMENTED / IMPLEMENTED_UNVERIFIED / QUALITY_REGRESSION / UNKNOWN**。  
旧版事实来自原件（`workbench.html` SHA `9853408f…`；`03_拆片` 111个 dna JSON）；当前事实来自本 checkout 代码 + 2026-12-21 隔离端口8917实际HTTP测试。**不是只按名称判定。**

> 关键总判断：**没有一项完整的“拆片助手/Video DNA”能力可称 PRESERVED。** 仅有底层 ASR 词/句时间戳→字幕/原声文档这一小片段部分保留。当前本地API是“口播视频→一句一镜 talking”，不是 Video DNA 拆片助手。

## A. 内容结构 / Video DNA 维度

| 能力 | 旧版状态（证据） | 当前状态（位置/测试） | 迁移结论 | 下一步 |
|---|---|---|---|---|
| 主题、定位、一句话判词 | 有（`semantic.look_guess`71文件、`arc_guess`70、Coze `verdict` text schema） | 无对应字段；ingest doc只有talking/caption/audio | **LOST_IN_MIGRATION** | 在Director Brief中保留主题/定位/赢点，并对齐受众目标 |
| 叙事结构/arc/七拍 | 有（`arc_guess`70；`beats`、rules 1七拍；旧`layers`50条） | 无；当前“镜”=ASR句（25s→7句、抖音→10句、XHS→22句） | **LOST_IN_MIGRATION** | 重建结构分段：hook→…→CTA，需时间锚/证据 |
| 开场钩子 | 有（`semantic.hook_type`71；Coze hook type/text/why） | 无（只能从首句旁白看到文本，无语义类型） | **LOST_IN_MIGRATION** | 建 hook schema+类型/时长/画面/文案；验证识别准确率 |
| 结尾/CTA | 有（`semantic.cta_type`70；`cta_detail`等） | 无 | **LOST_IN_MIGRATION** | 同 Director-Critic 的 brief match维度 |
| 信息密度/节奏 | 有（`chars_per_sec`87、cut_density90、shot_len_dist58、shot_len_distribution v2 9） | 只在HTTP返回有chars计数；doc无节奏分析；无camera cut分析 | **LOST_IN_MIGRATION** | 恢复可机检节奏指标并区分“说话节奏/画面节奏” |
| 情绪/张力/观感动力 | 部分有（semantic.emotion70、tension/弧线等部分；D1–D6方法） | 无 | **LOST_IN_MIGRATION**（旧版仅部分） | 评价以“观感动力/证据”拆；别把情绪当统一真值 |
| 复用结构公式/可迁移配方 | 有（`reusable_recipes`58、matched_moves70、build_order/material_budget等） | 无 | **LOST_IN_MIGRATION** | 保留旧配方/规则；补 `applies_when/breaks_when`(rule_scope) |
| 素材/制作方法/成本档 | 有（`production_method`103、`method_evidence`46、`cost_tier`58、`motion_intensity`58） | 无 | **LOST_IN_MIGRATION** | 作为Director判断素材可行性/成本的基础 |
| 目标受众（明确字段） | **未见明确统一字段**；只有user_tag/风格/品类等间接信息 | 无 | **NOT_IMPLEMENTED** | 新schema必须显式 audience/intent/success metric |

## B. 镜头 / 摄影 / 视觉 / 音频 DNA

| 能力 | 旧版状态（证据） | 当前状态 | 迁移结论 | 下一步 |
|---|---|---|---|---|
| 镜头切点/分镜边界 | 有（`scenes`91、`cuts`91、`avg_shot_sec`91；scenedetect+门禁） | 无视觉切点；doc `composite`数=ASR句：E04→7句 vs原稿6镜；抖音→10句 vs原9镜；XHS→22句 vs原8镜 | **LOST_IN_MIGRATION** | 恢复帧级 cut detection 并区分“内容句”/“画面镜”；不允许把句数叫镜数 |
| 关键帧/画质/边缘/文字区 | 有（`visual.key_frames`90、white/dark/edge/text_region） | 无 | **LOST_IN_MIGRATION** | 作为Visual Critic技术指标（曝光/空白/边缘） |
| 景别/构图 | 部分（VLM `look_guess`71；`景别`字样28；Coze look.camera.framing） | 无 | **LOST_IN_MIGRATION**（旧版部分） | 转成可枚举shot size/主体位置/负空间等 typed 字段 |
| 运镜/摄影机运动 | 部分（`moves_detected`71、35文件含“运镜”；`分镜层`33带M01–M12及可靠性/边界） | 无 | **LOST_IN_MIGRATION**（旧版部分） | 需清楚标记实测/推断；先恢复M01缩放/M02方向等可验证项 |
| 焦段/相机姿态/精确运镜参数 | 未见统一可验证字段；多靠VLM文字或动效推断 | 无 | **NOT_IMPLEMENTED** | 后续加相机元数据/估计、标confidence；严禁冒充实测 |
| 色彩/色调/调色 | 有（`color`94、dominant_color/brightness/saturation；VLM palette70） | 无 | **LOST_IN_MIGRATION** | 颜色统计可客观算；风格描述仍主观看 |
| 光线/氛围/材质描述 | 部分（semantic look/strength等；非稳定统一字段） | 无 | **LOST_IN_MIGRATION**（旧版部分） | 灯光方向/色温/反射需新实测；VLM描述加证据 |
| 字体/字幕样式/版式/包装特效 | 有（`typography`71、`card_style`71、visual.*/layout/HUD） | 仅ASR文字→caption；没有原片字体/位置/描边分析 | **LOST_IN_MIGRATION** | 继承旧schema；区分源片实测与目标创作规格 |
| 音乐BPM/节拍/响度/静音/音效 | 有（audio: bpm94、beats84、integrated_lufs89、true_peak89、silence92） | 原声音轨保留；无BPM/节拍/响度分析 | **LOST_IN_MIGRATION** | 恢复BPM/节拍/静音段、人声占比；和剪辑点对齐做节奏分析 |
| 转场/镜头语法/动效实测 | 部分（cut_reason/viewer_task9；分镜层M01–M128项/边界；cut_grammar由方法描述） | 无 | **LOST_IN_MIGRATION**（旧版部分） | 定义实测转场/镜头连接列；保留旧规则适用范围 |
| Video DNA v2新增维度 | 部分（viewer_task/color_semantics/cut_reason/shot_len_distribution/rule_scope仅9文件显式） | 无 | **LOST_IN_MIGRATION**（旧版未全量） | 保留v1/v2兼容，新增typed扩展，不要硬统一缺失 |

## C. DNA 转化、复用、修改

| 能力 | 旧版状态（证据） | 当前状态 | 迁移结论 | 下一步 |
|---|---|---|---|---|
| 参考视频→新脚本/创意方案 | 有：`tdSystem` 输出 `dna` + `script`（7-9镜、target_sec），`callTeardown` 模型调用 | 无；library `tear()` 是静态 TEAR 文案；`fakePick` 明写“原型不真传” | **LOST_IN_MIGRATION** | 把旧 schema 改造成可验证的Director→script API；不要恢复假演示 |
| 内容模板应用/重铸 | 有：`applyTemplate(tpl)` → 以当前 brief 的 copy/pic 重排模板 | 无内容模板；当前 `src/templates/library.ts` 的 `applyTemplate` 是片头/片尾**视觉模板**，同名不同义 | **LOST_IN_MIGRATION** | 名称隔离（ContentTemplate vs visual template）；重建typed content template |
| 多目标/多时长变体 | 有：Coze `target_sec`、`fitTotal` | 无 | **LOST_IN_MIGRATION** | 设计brief→variant；用约束求解+验证 |
| `buildScript()` | 有：LAYOUT/DUR/COPY/PIC/SND/ASSET→shots；缺时长键先fallback22再fitTotal（旧源541–569） | 无对应（全仓无定义/调用） | **LOST_IN_MIGRATION** | 不建议直接搬运旧浏览器函数；重写为typed script compiler，保留playbook |
| `injectAll()` | 有：capacity/price/duration灌入兑现/证据镜（572–588） | 无 | **LOST_IN_MIGRATION** | 转成可替换字段/证据槽，并与事实表绑定 |
| `fitTotal()` | 有：按比例round+±1调平，1≤dur≤maxDur（2200–2225） | 无 | **LOST_IN_MIGRATION** | 恢复为显式约束求解，与“实测TTS/帧时长”契约分开 |
| `diffShots()` | 有：positional比copy/pic/tag/dur→nos/detail（590–602） | 无 | **LOST_IN_MIGRATION** | 需要更稳的shot-id/结构diff（不仅位置） |
| `mergePatch()` | 有：只更新已存在字段；动态值/点路径；返回filled（785–817） | 无（仅有MAICut其他patch体系，不是同语义） | **LOST_IN_MIGRATION** | 变成带来源/版本/验证的typed patch |
| 迭代重算/局部修改/状态保存 | 有：refresh()重算、S.override、localStorage库；diffShots | 部分通用MAICut草稿/历史有，但**与DNA无连接**；拆片UI是静态 | **LOST_IN_MIGRATION**（拆片链） | 明确状态模型：观察数据/解释/创作计划三层，不互相覆写 |
| old HTML/localStorage库可迁移 | 旧Coze `workbench.html` 真函数；库为localStorage | 新MAICut无DNA数据导入器/兼容层 | **LOST_IN_MIGRATION** | 先只读import raw DNA+provenance；不要覆盖原数据 |

## D. 当前实际能跑的能力 / 质量

| 能力 | 旧版状态 | 当前状态（实际） | 迁移结论 | 下一步 |
|---|---|---|---|---|
| 视频上传→ASR→词/句时间戳→字幕/原声轨 | 旧有 `text.transcript/words/sentences`（103/84/103） | **真的** `/api/ingest/video`：25s→7句/201/4.9s；抖音33.8→10句/201/7.0s；XHS61.8→22句/201/13.5s | **PARTIALLY_PRESERVED**（基础时间层；非DNA） | 用本地可跑ASR保住；再做词错率对照 |
| 源元数据：时长/宽高/fps/aspect | 有 `meta` | 有（ingest response/doc.project） | **PARTIALLY_PRESERVED**（源时长保留但成片时间线见下） | 记录provenance、单位 |
| 源视频完整时长→当前时间线 | 旧DNA `duration_sec`保留25；scene覆盖全片 | 当前doc总长19.433/28.9/59.867，源为25/33.8/61.8；静默尾被截 5.567/4.9/1.933s | **QUALITY_REGRESSION**（产物长度丢尾） | 明确尾帧保留策略；至少不得默认丢源画 |
| 无口播/纯视觉品牌片 | 旧管线有镜头/色彩/音轨/VLM，可不靠语音 | 当前3例NO_SPEECH 422（E06 S1 6s、E04品牌44.1s、E06综合19s） | **LOST_IN_MIGRATION** | 无口播必须可做视觉分析；当前API不能 |
| “拆片助手”主UI上传/拆解 | 旧版真实调用模型/改脚本 | `fakePick()`=“原型不真传”；`tear()`=静态TEAR；模板列表静态；本地没有分析调用 | **LOST_IN_MIGRATION**（仅demo外壳） | 删除假成功路径或清楚标DEMO；链接真实API |
| M9“学节奏” `/template/learn` | 旧DNA有节奏指标 | 当前客户端存在（library.html:4661）；本地server=404；外部host=400（ASR volc资源未授权、whisper python3 ENOENT）；无声E05S1也400 | **IMPLEMENTED_UNVERIFIED** | 修外部ASR或改走本地 API；不能把静态六项当DNA |
| 本地 server 对 library 其他依赖（drafts/styles/...） | 旧Coze服务有自己后端 | 当前 repo `src/server/http.ts` 无 `/api/drafts`等一批调用；默认host却指向外部 `hfx7szty3b.coze.site` | **IMPLEMENTED_UNVERIFIED / 外部依赖**（待系统检查） | 盘点全量端点；本仓库不可独立支撑拆片UI |
| 旧/当前同视频分析质量A/B | 旧 Coze工作流/模型未可在本机恢复运行；现有DNA来自其它源 | 新ingest 3条结果可见；旧旧输出同源A/B无 | **UNKNOWN** | 不能比较准确率；需固定3条同源+旧模型恢复或重跑才可评 |
| Visual/视频理解专业深度 | 旧有明显积累（四层法/D1-D6/门禁/111产物） | 当前拆片UI无，API仅ASR；无多模态镜头理解 | **LOST_IN_MIGRATION** | 见报告下一阶段与Director-Critic |

## E. 五个状态的分开记录（本轮实测）

| 问题 | 结论 |
|---|---|
| UI入口存在？ | `library.html` 有“拆片助手”页面/上传框/模板/AI回复；但 `fakePick`只填文字“原型不真传”，`tear()`是静态文案；**入口≠功能** |
| 后端API存在？ | 当前本地有`POST /api/ingest/video`；**没有**`/template/learn`、`/api/drafts`、`/api/recipes/adopt`、`/api/suggestions` 等 library 调用（本checkout） |
| 代码函数存在？ | 当前有 `assembleVideoDocument`/`buildVideoDocumentFromAsr`/`ingestVideo`；旧六函数在当前代码未找到对应定义/调用；同名 `applyTemplate`是视觉模板 |
| 成功执行？ | `/api/ingest/video` 3条有口播→201成功；3条无口播→422 NO_SPEECH；`/template/learn`本地404、外部400。 |
| 达到预期？ | 当前产出是ASR句→talking+字幕+原声，**达不到旧Video DNA拆片/配方/脚本目标**；质量不能称迁移成功。 |
