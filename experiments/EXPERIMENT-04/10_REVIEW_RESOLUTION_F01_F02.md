# 10 — EXPERIMENT-04 Round08 审查 F-01/F-02 解决记录

- 修订日期：2026-12-20
- 被审查对象：Round08 / 固定 delivery commit `9077d1195998736c7bde9a8cfe515de4c6b0ac68`
- 原审查 Verdict：`PASS_WITH_FINDINGS`（总体方案通过；保留两个 P1 findings）
- 本文件对应：**设计修订与管理性记录，不是产品能力验证，也不等于执行授权。**
- 保留原则：Round08 的 commit `9077d119…`、手稿报告状态与 L1/L2/L3 不被覆盖；修订作为新的 commit/新的 Review Resolution Round（`MAICut-20261220-09`）交付，原 Round08 仍可访问。
- 本文件不修改 Round08 原始文本——历史文本仍在 commit 里；当前工作树为修订版。

## 1. F-01 — 评分 PASS / PARTIAL 条件逻辑重叠

### 1.1 Finding（原话要点）
- PASS 与 PARTIAL 的判定条件存在逻辑重叠；要求 PASS、PARTIAL、FAIL、无法判断互斥，所有加权/单维组合有唯一判定，不许改权重掩盖，给边界案例验证。

### 1.2 根因
Round08 的 03 §3 写了：
- PASS = Gate全过 + 加权≥3.0 + 无任何维<2；
- PARTIAL = Gate全过 + 加权2.5–2.99 **或一维2（仍≥2）**。

其中“一维=2”的 PARTIAL 分支**没有限制加权<3.0**；例如 D=(2,2,2,3,4,4,4,4) 的 W=3.00，PASS 与 PARTIAL 同时为真。不能只按排列顺序“优先 PASS”掩盖条件重叠。

### 1.3 解决（03 §3，2026-12-20修订）
使用**按顺序、互斥且穷尽**的判定树（不再用并列 bullet 条件）：
1. Gate=失败 → **FAIL**（不管W）；
2. gate未决 或 D1…D8 缺失/非法/未仲裁 → **UNRESOLVED（无法判断）**；
3. gate=通过且8维完整有效：
   - 任一D_i≤1 → **FAIL**；
   - W<2.50 → **FAIL**；
   - 2.50≤W<3.00 → **PARTIAL**；
   - W≥3.00 → **PASS**。

- **权重完全未变**：15/15/15/10/10/10/10/15（合计100）；锚点/门槛数值不变。
- 删除旧“一维=2可PARTIAL”分支：D_i=2且 W≥3/其他维≥2 → 唯一PASS；D_i=2且 W<3 → PARTIAL。
- “无法判断”是证据不足/未决，不是质量分档；不得自动补齐。
- 评分者同维差≥2的仲裁流程保留；仲裁未完成仍 UNRESOLVED；最终分类只接受0–4整数；缺失/0.5/非法→UNRESOLVED。
**详见03 §3.1–3.4（当前工作树）。**

### 1.4 边界测试与验证证据
- 可复跑脚本：[research/scoring_boundary_tests.py](research/scoring_boundary_tests.py)
- 机器输出：[research/scoring_boundary_results.md](research/scoring_boundary_results.md)
- **全枚举**：gate=通过、8维完整整数评分 `5^8 = 390,625` 个组合 → PASS=3,501、PARTIAL=2,820、FAIL=384,304；gate=失败的另390,625个组合→全为FAIL；合计781,250个complete组合无重叠/无空档。用独立谓词计数复核 **overlap=0、gap=0**，脚本所有断言通过（exit 0）。
- **Gate 失败覆盖**：即使D全4、W=4.00也判 FAIL；不因高分翻案。
- **缺失输入**：D8缺失/只有3项/ gate未决 → UNRESOLVED（不得进数值档）。
- **边界案例**（详见结果文件）：W=3.00→PASS；2.95→PARTIAL；2.50→PARTIAL；2.45→FAIL；D1=0且W=3.25→FAIL；D1=1且W=3.55→FAIL；D全2(W=2.00)→FAIL。
- **测试发现的修后缺陷**：D 只有3项曾被分类器当作有效→已修为长度≠8即UNRESOLVED。这是本finding解决过程中真实被测试抓到的；不是假装一步到底。

### 1.5 F-01 的边界/未解决
- 该验证是**评分规则的形式/枚举测试**，不是成片质量验证，也不是外部审查确认。
- 未改任何权重或已有rater流程实质；若未来要改weights仍须预注册、留旧版——本轮没有改。
- Workbench finding行的最终状态由 Workbench记录；本文件不自行把它标closed。

## 2. F-02 — MAICut 产品实际执行能力 vs Harness 临时执行能力边界

### 2.1 Finding（原话要点）
方案没有充分说明：MAICut产品自身实际能执行什么；Harness仅提供什么临时协助；外部模型/工具提供什么；关键能力如何对应执行证据；Harness临时完成不得计为产品能力；现有产品不能承担的步骤必须记为缺口，不能用Harness绕过后称通过；不要求本轮改产品代码；必须回答如何在不让Harness代替产品执行下验证真实能力，产品不足要指出并给最小路径。

### 2.2 现状审计（有证据）
新增 [research/maicut_product_capability_inventory_20261220.md](research/maicut_product_capability_inventory_20261220.md)：
- 审计基线：本分支 `889e9c84…`（Round08发布的state），产品文档最后更新2026-12-14；只读源码/文档/API路由；**没有执行付费TTS/生成、没有改产品代码**。
- **当前产品能自行执行的**：已有文案/口播视频→TTS/ASR→规则排镜；时间轴/字幕/转场/版式/音频 ops；渲染/技术QC；合规词扫描；B-roll本地素材池；部分有限数字人i2v/口型（需consent、成本闸，3min全片耗时仍超目标）；批量/导出。
   - 证据：`src/server/http.ts:592`(new-project), `:380`(ingest), `:662`(ops), `:1579`(render); `src/pipeline/new-project.ts:93-152`; `src/chat/intents.ts:1-40`; `src/render/qc.ts`; `src/ai/image-to-video.ts:1-6,15-17`; `docs/PROJECT.md` 等。
- **当前产品没有的（G-01…G-09）**：brief→受众/创意、自主研究/事实核查、自动脚本/故事/分镜（`createProject`输入明确是`script:string`）、通用图像/视频生成与供应商/成本路由（源码仅数字人i2v）、跨镜一致性检查、通用工具候选横评、内容质量/盲评/事实 gate的产品闭环（现有QC只是技术拼装；eval基准0/20）、统一run/provenance/重复门槛、全场景权利/披露审计。
- **逐场景结论：E4-A/B/C/D/E在现状下均不能被产品原生完整执行。** 这不是“产品什么都不会”，而是不能把上述缺失步骤交给Harness后还叫产品能力。

### 2.3 解决（05/07为正文）
1. **05 全文改为F-02修订版**：
   - 新增 §0“F-02结论”（当前产品能力/缺口；当前不能产品原生完成任何E4）；
   - §1定义“MAICut产品能力/ Harness H/ External X / Human U”；
   - **L0–L4只对产品原生证据**；H类单列H1集成演示，**不得计为L1–L4**（保留L0–L4名称和含义方向）；
   - §3.1当前执行责任矩阵：每关键步骤现在实际由谁做/产品入口/能否计入（多数为H或缺口）；
   - §3.2目标责任矩阵：产品必须执行的P/H可做边界/X/U；
   - §4必需证据字段：`product_entrypoint`, `product_build`, `product_run_id`, 输入输出hash, executor, evidence_class, `counts_as_product_capability`；列每项关键能力的证据；`counts_as_product_capability=true`仅当产品入口/版本/run/哈希齐全；
   - 规定：产品缺口≠能用Harness补；找不到产品入口 → GAP_UNSUPPORTED；若混合只能报产品子能力+整体不算产品通过。
2. **07 全文重写为F-02版**：
   - 开头回答“不让Harness代替产品下如何验证”：只有产品原生P证据才计，当前不能执行完整E4；先产品能力前置。
   - 新增 **D-0 Product-Native Readiness Gate**，当前检查结果 FAIL（G-01…G-09）；P0/P1/P2不启动。
   - 两条轨道不得混：Product-native verification（可计）/ Harness-assisted H1（不可计）。
   - **最小后续路径**：PN-0（现有产品子链基线，无产品新码，给定Human文案；不是E4通过，预算最多原P1内≤$20）→PV-1（最小产品缺口垂直切片，需另行产品代码授权：brief→创意/脚本/分镜、通用素材生成适配器、一致性/质量gate、run/cost/provenance/重复记录；本轮不改代码）→E4-A产品原生pilot（原首个pilot保留）→通过后才可能原顺序P2。
   - 预算不扩大：原 caps P0≤$120/P1≤$150/P2≤$550（+20%缓冲）仍未授权、无新增；PN-0向原P1内；PV-1产品开发另估另批；不授权P0/P1/P2、实际生成、发布、产品开发或main修改。
3. **02/04/06/08/09/00/README同步**：这些文件顶部/关键处新增F-02指针：Harness工具研究/设计文档属H非产品；原任务书是目标规格；当前D-0 FAIL；没有改五场景、产品广告首Pilot顺序、权重、L0–L4、历史失败记录；不重做大规模工具研究。

### 2.4 直接回答
**问：在不让Harness代替产品执行的情况下，我们如何通过EXPERIMENT-04验证MAICut自身真实能力？**
答：按05的P证据规则，唯一可行的路径是：产品必须成为每一步的实际执行者，Harness仅作为测试驱动/记录；若产品没有某步骤入口，该场景标 GAP_UNSUPPORTED，不计为产品能力。当前产品缺 G-01…G-09，因此**目前无法产品原生验证完整E4**；应先按07的PN-0→PV-1→E4-A产品原生pilot路径补齐并另获授权，不能以Harness拼接替代。

**问：若现有产品能力不足？**
答：**明确指出：不足**（G-01…G-09，且五场景均不能产品原生完整运行）。最小后续路径是 PN-0（只验证现有子链，最快可见）→PV-1（最小产品缺口切片，需另立产品代码工作/D-0复评）→E4-A产品原生pilot；在此之前不批准P0/P1/P2。**本轮不改产品代码**。

**当前产品实际可以做的边界**（不得夸大）：给定文案→TTS→规则排镜→给定素材→编辑→渲染→技术QC；以及已有口播、B-roll池匹配、受限授权数字人；不是从brief自主选工具/创意/生成多场景成片。
**Harness本轮做的设计/研究**：本文件、00–09修订、工具调研、rubric测试脚本 = H/设计，不计产品能力，不得升L级。
**外部模型/工具**：视频/图像/TTS/音乐/理解/NLE/FFmpeg等是X；产品调用也不把它们算自研；只计产品调用/约束/编排；当前产品除受限i2v外没有通用生成适配器。

## 3. 状态与边界（必须区分）

- **本 Round08 Review 收件**：见 Workbench状态（R-01 maybe pending_human_confirmation；无自行CHATGPT_REVIEWED）。
- **Round09 Review Resolution**：新的assessment round，仍只 `HARNESS_REPORTED`；等待 ChatGPT/Human复核；**不是新的执行授权**。
- **CHATGPT_REVIEWED**：只有 Human 通过 `/workbench confirm-review <round> <review-id>` 才写；当前**未设**。
- **HUMAN_ACCEPTED**：只有 Human 通过 `/workbench accept <round> <commit>` 才写；当前**未设**。
- 不应将“提交修订/自审通过”写成外部review通过或Human接受。
- **不授权 P0/P1/P2 实际执行**；实际花费0、无视频、无产品代码/main修改。

## 4. 交付清单（本轮）

- 修订：[03_EVALUATION_RUBRIC.md](03_EVALUATION_RUBRIC.md) §3（F-01）、[05_CAPABILITY_ATTRIBUTION.md](05_CAPABILITY_ATTRIBUTION.md)（F-02）、[07_EXECUTION_ORDER_AND_NEXT_AUTH.md](07_EXECUTION_ORDER_AND_NEXT_AUTH.md)（F-02/min path/budget）
- 本文件：F-01/F-02解决证据、边界案例索引、责任矩阵/最小路径摘要
- `research/scoring_boundary_tests.py`, `research/scoring_boundary_results.md`
- `research/maicut_product_capability_inventory_20261220.md`
- 同步指针：00,02,04,06,08,09,README
- Workbench新 Round09（delivery commit、publication、verified、L1/L2/L3）——见 Round09 handoff。
- 原始 Round08 commit/报告/状态保留，不覆盖。
