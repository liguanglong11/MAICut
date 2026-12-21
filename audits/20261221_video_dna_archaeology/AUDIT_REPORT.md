# 拆片助手 · Video DNA 能力考古与迁移审计

**日期**：2026-12-21 · Asia/Shanghai  
**分支**：`audit-video-dna-archaeology-20261221`（从 E06 head 分出，未改 main、未重构、未删除/迁移原DNA数据）  
**状态**：**SELF_REVIEW_PASS（Harness内部：交付/证据/限制自审）**；待 ChatGPT 后续评估（**HARNESS_REPORTED** 在 Workbench 发布后记录）。无付费、无新模型API购买、无正式发布。

## 0. 结论先行

1. **旧版不是“只会ASR/字幕/逐镜”的简单工具。** 旧环境有两套不完全相同的资产：
   - **A. Coze「砚坪乐脚本」workbench**（源文件仍在）：`buildScript / injectAll / fitTotal / diffShots / mergePatch / applyTemplate` 六个函数+`tdSystem`拆片prompt，能把视频/链接拆成DNA并产新script/模板；
   - **B. `AI导演渲染服务/03_拆片` 的真实Video DNA流水线**（`analyze.py` v1.3.2 + 111个`dna_*.json` + TEARDOWN_METHOD）：镜头切点、色彩、BPM/节拍/响度、ASR词/句、关键帧、制作方式/成本、VLM语义（hook/arc/CTA/look/typography/emotion/reusable_recipes）、四层L1–L4、六维D1–D6、v2字段及门禁。
   **两者没有互相调用证据**（六函数在03_拆片无引用；全盘grep只在旧bug报告提到buildScript），不能混称一条已合并工作流。
2. **迁移到当前 MAICut 后，Video DNA 拆片能力基本没有保留。** 当前本地只有 `/api/ingest/video` → 口播ASR→一句一镜 talking document（视频/原声/字幕）。没有镜头切点、关键帧、色彩、音质/节拍、VLM语义、DNA、模板再生成或旧六函数实现。
3. **当前 `library.html` 的拆解主流程是静态DEMO**：`fakePick()` 明确说“原型不真传”；`tear()` 用TEAR静态文本几分钟前输出“科技蓝6镜42秒”；上传/模板列表也是静态。它不是“UI入口存在=有功能”。
4. 当前唯一看似真实的 UI 支线 **M9「学节奏」**调用 `POST /template/learn`：**当前仓库本地 server 没有该路由（实测404）**；前端默认指向旧 Coze host `https://hfx7szty3b.coze.site`；该 host 上接口存在但对有口播8s片也返回 **HTTP400 ASR不可用**（volc资源未授权、whisper `spawn python3 ENOENT`）。所以现在这条 UI 路径也是 `IMPLEMENTED_UNVERIFIED/不可执行`。
5. 在本 checkout 的本地 server 真正跑通的三条都是：E04 25s广告→7句/201；E02抖音33.8s→10句/201；E02小红书61.8s→22句/201；3条无口播片（E06 S1 6s、E04 44.1s品牌证据片、E06综合19s）均 **422 NO_SPEECH**。成功产物 **只有ASR句→talking/字幕/原声**，不是旧 DNA。
6. **有客观质量问题**：当前文档“shots”其实是 ASR 句数，不等于画面镜头数（E02抖音10句 vs 原9镜；小红书22句 vs 原8镜；E04 25s 7句 vs 原6镜）；并且时间线以最后一句结束而截掉片尾（25→19.433s；33.8→28.9s；61.8→59.867s）。这不是普通“UI差异”，是迁移后产物保真度下降（**QUALITY_REGRESSION**）。
7. **旧DNA可以给 Director-Critic 提供种子，但不能原样直接当地基。** 它有价值（hook/arc/CTA/观感动力/素材配方/门禁/证据边界），但多为VLM自由文本、版本混杂（v2只有9个文件显式有），缺统一 typed schema/时间锚/置信度；需只读保留原件+加typed adapter/新维度，而不是丢弃或强行统一。

## 1. 证据来源与可恢复性

- **旧 Coze workbench源文件**：`~/Coze/Drive/砚坪乐脚本/pages/workbench.html`，142,623B，SHA256 `9853408f8dba81b1c904c4f1620ba727333090dd1b95e80c2947a5a459fccfb6`；已复制到 `evidence/old_snapshot/workbench.html`。
- **旧 DNA**：`~/Coze/Drive/AI导演渲染服务/03_拆片/`。目录111个 `dna_*.json`（含旧备份/变体；45个名含`.v1.json`），README自述“24条现役正本”，但“现役集合”本轮未拿到索引对照→**不拿24当已核实计数**。全部111 JSON的hash/大小/顶层字段覆盖在 `evidence/old_dna_manifest.json`。示例 `dna_08c09bb5df.json`（21K，23.03s，7镜）已复制。
- **旧方法/代码**：`TEARDOWN_METHOD.md`、`README.md`、`tools/analyze.py`已复制（`evidence/old_snapshot/`）。
- **Coze平台工作流图/登录态/在线部署**：未访问；没有找到导出的 workflow JSON。**不能确认线上状态**。有本地源文件足够做源码级考古，但不能把“曾存在文件”说成“线上现在可用”。
- **旧 DNA 管线本轮没有重跑**：`analyze.py`依赖旧 `/Coze`/`/root` 路径、VLM key和whisper等；当前用户环境无这些路径/密钥。旧DNA来自其它源；同源旧/新A/B=**UNKNOWN**，不能算质量分数。
- **当前代码**：`frontend/library.html` SHA `c66c40f1…`（300,558B）；`src/ingest/video.ts` SHA `b45be5ae…`；`src/server/http.ts` SHA `b8268d26…`；`src/asr/realtime.ts` SHA `d724f1ce…`。
- **当前实际运行**：隔离 `MAICUT_DATA=/tmp/e05audit_maicut_data` 启动 port 8917；未污染真实 `data/`。原始请求/结果在 `evidence/ingest_*.json`、`doc_*_ingest.json`、`evidence/current_runtime_results.json`。

## 2. 六个旧函数的真实逻辑（不是从名字猜）

来源行号：`workbench.html` 541/572/590/604/785/1916/2200；原文片段 `evidence/old_function_snippets.txt`。

| 函数 | 真实逻辑（源码核验） | 调用/输出 | 迁移状态 |
|---|---|---|---|
| `buildScript()` | 读 `S.brief.constraints.duration_sec`→`LAYOUT[n]`、`DUR[n]`；按出现次数取 `COPY[cat][tag]`（`S.ver`轮转）、`PIC[cat][tag]`、`SND`、`ASSET`；生成 `{no,start,end,dur,tag,asset,pic,copy,snd}`；先`injectAll`；无精确LAYOUT→fallback LAYOUT22，再`fitTotal`并重算start/end | 返回 `{n,shots,total}`；refresh/渲染/模板源 | 当前无；`LOST_IN_MIGRATION` |
| `injectAll(shots,b)` | `INJECT[cat]`模板 `.replace("{v}",val)`；按顺序把 `offer.capacity→兑现镜`、`price→证据镜`、`duration→证据镜`灌入第一匹配shot；已用`no`防止重复 | 修改shots.copy | 无；`LOST_IN_MIGRATION` |
| `fitTotal(arr,target)` | scale=target/sum；round每镜dur并clamp [1,max(6,ceil(target/len))]；最多60轮按当前和±1调整（升取最长可升，降取最短可降）直到等于target | in-place改dur→buildScript重算tc | 无；`LOST_IN_MIGRATION` |
| `diffShots(oldS,newS)` | 按**位置**比较 `copy/pic/tag/dur`；返回 {nos,detail}；detail只写copy改变 | 见refresh里保存lastShots后diff | 无；`LOST_IN_MIGRATION` |
| `mergePatch(patch)` | 支持`patch.patch`或点路径(g.k)；只允许写`S.brief[g]`已有key；跳过null/''/[]；对象→JSON字符串；不同则覆盖并push filled | 模型问答回填；只有“fill”并非immutable merge | 无；`LOST_IN_MIGRATION` |
| `applyTemplate(tpl)` | 必须allAnswered/非空shots；先buildScript当前brief→按tag建pools，模板shot取当前pool（循环）或fallback到当前第i镜；dur取模板dur（≥1）；最后按brief目标`fitTotal`；写 `S.override={title,tpl_id,note,shots}`，refresh | 模板重排；当前brief文案 | 无内容模板；当前`src/templates/library.ts`的`applyTemplate`是**片头/片尾视觉模板**，同名不同义→`LOST_IN_MIGRATION` |

**边界**：这些是浏览器内纯JS函数，靠 `S.brief`/常量数组/`S.override`/localStorage运行；没有独立API/JSON Schema。本轮**只做源文件+调用关系核验，没有执行旧交互**；不能把“存在函数”当“今天线上仍可运行”。

## 3. 旧版 Video DNA：定义、结构与真能力

### 3.1 Coze脚本工作台的 `tdSystem(videoMode)`（VLM prompt schema，非强校验）

`dna`：platform/title/author/duration_sec/shot_count/avg_shot_sec/verdict；`hook{type,text,why}`；`beats[{t,role,what,why,judge}]`（七拍：钩子→兑现→证据→爽点→呼吸→代入→动作）；`copy_formula`；`visual_recipe[]`；`audio`；`look{subtitle,color,camera{framing,movement},transition,sfx,music,props,effects,judge,basis}`；`transferable[]`；`not_transferable[]`；`confidence`；`basis`。同一schema还有 `script{title,total_sec,note,shots[{dur,tag,pic,copy,snd}]}`。

硬规则里明确：没画面就写“未核”；不能编数据；原文>60s拆8–14段；新脚本7–9镜、每镜1–6s、总时长=target_sec；输出JSON。它是**prompt文本**，不是可执行校验器/数据库schema。

### 3.2 真实 `03_拆片` DNA JSON（实际文件字段，非prompt）

- root：`id/source/source_note/analyzed_at/origin_line/origin_line_evidence/duration_sec/user_tag/user_note/meta/scenes/color/audio/text/visual/production/semantic/matched_moves/new_move_candidates/cost_est_yuan/analysis_sec/分镜层`等（111文件聚合见manifest）。
- `meta`：duration/width/height/aspect/orientation/fps/vcodec/acodec/bitrate/sample_rate/channels/size/avg_shot/scene_count/cut_density。
- `scenes`：scene_count/avg_shot_sec/cuts/scenes[{t0,t1,dur}]/cut_density_per10s/shot_len_dist，部分min/max/v2 `shot_len_distribution`。
- `color`：dominant_color/brightness_0_1/saturation_0_1。
- `audio`：bpm/beats/rms_mean/rms_max/energy_peaks/integrated_lufs/true_peak_db/silence_segments/speech_ratio等。
- `text`：transcript/words[{w,t0,t1}]/sentences[{text,t0,t1}]/chars_per_sec；部分OCR subtitle。
- `visual`：key_frames[{at,white_pct,dark_pct,edge_density,text_region_count}]；部分look/subtitle位置等。
- `production`：static_pct/adjacent_mae/hf_time_ratio/production_method/method_evidence/motion_intensity/cost_tier/production_hint/segments；部分shots/segments双口径。
- `semantic`：arc_guess、look_guess、moves_detected、hook_type、cta_type、card_style、typography、color_palette、emotion、rhythm_feel、strengths、weaknesses、aesthetic_kernel、layout_types、hud_elements、reusable_recipes、new_move_candidates等（多数71文件，58个带后4项）。
- `layers` L1_whole/L2_elements/L3_structure/L4_material（50文件）；`分镜层` 动效参数（33文件，M01–M12含适用/可靠性/边界，不是处处可信）。
- **v2**（teardown_method说新片必须）：viewer_task、color_semantics、cut_reason、shot_len_distribution、B_match.rule_scope；**当前111文件中显式9个**（历史遗留，不能称全量）。

聚合覆盖（111条）：`semantic.hook_type`71、aesthetic_kernel58、reusable_recipes58；`audio.bpm`94、beats84、integrated_lufs89；`scenes.cuts`91、shot_len_dist58；`visual.key_frames`90；`layers`50；`分镜层`33；“运镜”字样35、“景别”28。**所以有镜头/色彩/音频/视觉语义的旧证据，但不是完整统一的专业摄影向量：无统一焦距/相机姿态/精确构图坐标；景别/运镜多为VLM文本或不可靠动效推断。**

### 3.3 从参考→新作品的转化

- `analyze.py`：贴链接/上传→下载→7步（probe→镜头切点→色彩→音频→ASR→像素/制作方式→VLM/LLM语义）→DNA JSON+候选配方；README称四层门禁、D6反向验证、`check_all.sh` exit0才算完成。
- Coze workbench：`tdSystem`响应同带 `script`；`callTeardown`→normalizeTd→写S.dna/S.dnaScript；可从DNA创建模板、重写文案、`applyTemplate`重铸结构。**因此“视频→DNA→新脚本/模板”在旧资产有明确证据。**
- 旧DNA **不是**已自动生成完整拍摄执行书：`script`只有镜/时长/文案/画面/音效，无反求摄影机/灯光/焦距/3D/约束求解；不同目标/时长的自动变体主要来自Coze的`target_sec`+fitTotal。

## 4. 当前 MAICut：入口、API、函数、运行、质量（五者分开）

**UI入口**：`frontend/library.html` line7标题“拆片助手”；有上传输入框、系统模板12、我的模板2、AI对话；但：
- `fakePick()` line4415: `已选好文件（原型不真传），点拆解`（仅改文本框）
- `tear()` line4420: 读静态 `TEAR` 数组，输出“6镜42秒/科技蓝抖音口播/配方库125个…”；随后插入静态模板。**无上传、无模型调用。**
- M9“学节奏”line4474/4661：实际`API.req POST /template/learn`，base默认 `https://hfx7szty3b.coze.site` (line1527)；localhost默认关闭API，要`?live=1`。
**当前本地 server**：`src/server/http.ts` **有** `POST /api/ingest/video`（line380）；**没有** `/template/learn`、`/api/drafts`、`/api/recipes/adopt`、`/api/suggestions`、`/api/styles`、`/api/motion/schema`等 library 客户端的调用（全src未找到）。

**本地 `POST /api/ingest/video`**（`src/ingest/video.ts` 355 `ingestVideo`→ASR→`buildVideoDocumentFromAsr`→`assembleVideoDocument` line164）：
ffprobe→抽音→ASR paraformer-realtime-v2→逐句生成 `composite(kind=talking){sourceInSec,fit:cover}` + `audio(trimIn)` + `caption{cues,words}`；一句话一镜；统一project 30fps；无视觉输入。
**实际测试（隔离server）**：

| 视频（真实参考/边界） | 原片/原真实镜数 | 结果 | asrMs / totalMs | 当前doc总时间线 |
|---|---|---|---|---|
| E04 LUMA 25s产品广告（6句旁白） |25s / 原分镜6镜 | **201 doc_1，7句** |4630/4888|19.433s（583f@30）**尾截5.567s** |
| E02 抖音33.8s（9镜） |33.8s /9镜 | **201 doc_2，10句** |6752/6955|28.900s（867f）**尾截4.9s** |
| E02 小红书61.8s（8镜） |61.8s /8镜 | **201 doc_3，22句** |13203/13461|59.867s（1796f）**尾截1.933s** |
| E04品牌/技术证据片44.1s（代理，非客户商单） |44.1s /无口播 | **422 NO_SPEECH** |~1986ms|-|
| E06 S1 QuietFocus 6s（产品广告PRO） |6s /无口播 | **422 NO_SPEECH** |~885ms|-|
| E06综合片19s |19s /无口播 | **422 NO_SPEECH** |~1408ms|-|
| library M9 → 当前local `/template/learn` |有口播8s压缩样 |**404 未知路径** |2ms|-|
| library M9 → 外部host `/template/learn`（E05无口播） |3s |**400 ASR不可用（无输出音轨）**|2271ms|-|
| library M9 → 外部host（E02口播8s） |8s |**400 ASR不可用（volc资源未获授权；whisper `spawn python3 ENOENT`）**|1514ms|-|

**文档字段**：doc source.type=`talking`, asrModel=paraformer-realtime-v2；items只有 `composite(talking)/audio/caption`（计数:7/7/7、10/10/10、22/22/22）；顶层的DNA相关字段为空/不存在。**成功API≠有DNA。**
**质量**：上述语数≠原镜数；doc总长<源；`/api/docs` summary照此显示（25s样例→19.43s）；“shots”命名易误导下游。ASR是否比旧whisper更准：**UNKNOWN**（未做同源同标签词错率）。
**运行度**：`/api/ingest/video`真正可运行（3/3口播成功）；但**不是从 `library.html` 的主上传按钮连过去**；现有UI主干是静态。

## 5. 迁移差异结论

- **PRESERVED**：严格意义的“拆片助手/Video DNA”能力=**0完整项**。
- **PARTIALLY_PRESERVED**：ASR→词/句时间戳→字幕/原声document 的基础层；源元数据（宽高/fps/duration）；API上传。均非DNA。
- **LOST_IN_MIGRATION**：Video DNA提取与转化绝大部分——镜头切点/关键帧/色彩/音频节拍与响度/制作方式/语义(hook,arc,CTA,look,typography,emotion)/素材配方/结构模板/旧六函数/迭代diff/多目标变体。当前没有对应实现（不是仅仅UI缺失）。
- **NOT_IMPLEMENTED**：旧新两边都没有的专门字段（明确audience/intent、焦段/相机姿态精确估计、系统视觉Critic量测）。
- **IMPLEMENTED_UNVERIFIED**：M9的`/template/learn`客户端；本地server缺路由、external ASR400，未取得成功结果。
- **QUALITY_REGRESSION**：ingest doc时间线丢尾（25→19.433等），把ASR句数当shots；没有保留旧DNA的完整时间/镜头结构。
- **UNKNOWN**：旧VLM/当前ASR的同源准确率、旧线上部署状态（只有本地源文件/旧产物）、旧“现役24”索引。
- **根因判断（NOT PROVEN但强证据）**：当前MAICut的“视频导入”是为“口播数字人管线”做的（`source.type=talking`），不是拆片DNA管线；迁移只搬了“ASR→句子→document”的骨架，未搬分析维度；library是界面原型/外调旧host。

## 6. 与 Director Intelligence / Cinematography / Critic / Production 的衔接

**继承（不要重做）**
1. 旧DNA原始数据及其方法论：四层、D1–D6、viewer_task、color_semantics、cut_reason、shot_len_distribution、rule_scope、gochi门禁；`failure_when/适用边界`的思想。
2. `tdSystem`七拍/CTA/hook/transferable/not_transferable/“未核”纪律；`analyze.py`的客观指标（cut density/BPM/LUFS/keyframes）和“观测≠推断”标注。
3. `script`/template/fitTotal的语义：目标时长、结构位、truth注入、差异。**不要搬旧JS实现**，转typed函数+单测。

**重做/新增**
- 当前先做一个只读 **VideoEvidence Store**（原文件hash、shot cuts、frame sample、transcript、audio metrics、颜色、OCR、confidence/provenance）；保留原DNA document只读，不覆盖。
- **DNA schema v3**：typed + 版本化；区分 `observed / inferred / creative-recipe`；每条带 timecode/evidence/confidence；保留旧v1/v2原文+迁移映射。加：受众/目标/creative intent、镜头purpose/shot size/composition、大致camera movement+confidence、灯光方向/色温、style traits（可枚举）、voice tone、brand/CTA/claim证据、可迁移/不可迁移边界。
- **Director-Critic**：先用旧DNA作为reference evidence，通过brief→“可迁移方法”而不是复制文案；critic按业务目标/证据冲突/可执行性评。
- **Cinematography Intelligence**：目前旧DNA不提供focal/lens exact，不可假装有；用显式假设+镜头参考库+试拍/评估补齐。
- **Autonomous Production**：不接新生成前先接现有ingest/时间线和旧script，保留geometry/hash验证。

**优先级（建议）**
P0（恢复认知前提）：停止把静态demo当已完成；给拆片能力做可验证的baseline/红绿清单；保留旧DNA只读import；建立同源3视频评测集。
P1：恢复“客观观察层”=shots/关键帧/颜色/音频/ASR/OCR/制作方式——大多可本地算，成本低，收益大。
P2：恢复typed DNA语义层（用VLM+人工抽检）；Director-Critic与旧recipe对接。
P3：camera/lens/lighting更高阶专业维度、变体生成、自动化验证。

## 7. 主动机会（未实测/仅资料判断）

可引入但未在本轮测试：场景切点+运动估计（PySceneDetect/光流/相机轨迹）、视频-语言模型（Qwen-VL/Gemini等，不指定版本）、镜头语言识别、视觉embedding检索、BGM节拍+shot-cut alignment、OCR/字体识别、shot graph/结构检索。 **不存在本轮实测数据，均标未验证**；不要买付费模型前先做免费/本地 baseline。

## 8. 最终12问

1. **旧版具备哪些能力？** 两套：Coze workbench的“DNA prompt+script+模板+六函数”；AI导演03_拆片的多模态DNA流水线（镜头/色彩/音频/ASR/画面指标/制作法/VLM语义/配方）。详见§2–3。
2. **旧DNA完整定义/数据结构？** 见§3：Coze `dna+script`文本schema；真实DNA的scenes/color/audio/text/visual/production/semantic/layers/分镜层+v2五字段。
3. **旧版能否从参考提取DNA并生成新方案？** **能，有代码+数据证据，但属旧环境、不可本机重跑**：`analyze.py`→DNA；Coze`tdSystem`→script/template；`buildScript`等→new shots。质量/线上可用性未重验。
4. **旧版有镜头/摄影/运镜/视觉风格分析？** **部分有**：真实cuts/scenes、色彩、BPM、视觉语义、look/typography；景别/运镜多为VLM文本，分镜层动效参数带可靠性边界。无统一焦段/相机姿态。
5. **完整保留？** **没有完整项。**
6. **部分保留？** ASR词/句时间→字幕/原声；元数据/上传API（且API不是UI主入口）。
7. **迁移丢失？** §5 LOST大项：镜头切分、关键帧、色彩、音频节奏、VLM语义、DNA字段、模板/脚本生成/六函数/迭代与状态→基本全失（或完全没有新等价实现）。
8. **当前真实能力边界？** 真：/api/ingest/video 3条口播→201 document(talking+audio+caption)。无：视觉/镜头/DNA；有口播才成功（无声422）；library主拆解mock；M9外部ASR400。
9. **质量是否退化？** 相对旧DNA的**证据覆盖/时长覆盖**是明显退化：没有观察维度且时间线丢尾（5.567/4.9/1.933s）、shots=ASR句；ASR准确率未同源A/B（UNKNOWN），不夸大。
10. **旧DNA可直接作Director-Critic基础？** **不可原样直接**：作为只读证据/方法论可；需typed adapter、时间锚、provenance/confidence、补充专业维度。
11. **还需哪 些维度？** 见§6：audience/intent、shot purpose/size、运镜+置信、焦段、光方向/色温、构图/材质、voice tone、brand/CTA claim、rule_scope、可执行/不可迁移边界。
12. **继承/重做/新技术？** 继承旧DNA、方法论、门禁、prompt规则；重做当前拆片管线和typed API（不搬旧JS）；新引入视觉模型/光流/镜头估计需baseline验证。**不要先造新架构，先把旧DNA接入并恢复基础观察层。**

## 9. 证据索引

- 旧快照：`evidence/old_snapshot/`（workbench.html, TEARDOWN_METHOD.md, DNA_README.md, sample_dna_08c09bb5df.json, analyze.py）
- 旧 manifest：`evidence/old_dna_manifest.json`、`evidence/old_assets_summary.json`、`evidence/old_function_snippets.txt`
- 当前证据：`evidence/current_evidence_locations.md`、`evidence/current_runtime_results.json`
- 实际请求/文档：`evidence/ingest_*.json`、`evidence/doc_*_ingest.json`、`evidence/template_learn_*`
- 能力矩阵：`CAPABILITY_MATRIX.md`

## 10. 本轮局限（必须保留）

- 旧线上Coze工作流不可访问/无导出workflow JSON；只有本地源文件+旧产物；不能确认线上最新部署。
- 旧 `analyze.py` 未重跑：依赖旧路径、/root whisper模型、VLM凭证；旧DNA不是本机新生成。
- 未做同视频旧版/当前版质量A/B；无盲评/专业标注；ASR WER没有基准；旧VLM分数无ground truth。
- 3条成功ingest不是“拆片质量验证”，只是证实ASR/talking document路径可运行。
- 当前库中有些别的 endpoint 缺失（drafts/styles/recipes/suggestions）在本次只读grep发现；未做全量系统可用性矩阵。
- 无付费、无新模型调用购买；未改main、未重构、未覆盖/删除原始DNA数据；新代码仅在审计分支的audit文件夹。
