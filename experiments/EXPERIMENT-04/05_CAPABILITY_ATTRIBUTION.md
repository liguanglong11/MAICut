# 05 — MAICut 产品能力 vs 外部工具 / Harness 临时协助（F-02 修订版）

> **F-02 修订 2026-12-20。** 本轮不修改产品代码；只更正“谁能计为 MAICut 能力”的判定规则与执行方案。
> 事实基座（源码/文档行号）：[research/maicut_product_capability_inventory_20261220.md](research/maicut_product_capability_inventory_20261220.md)。

## 0. F-02 修订结论（先读）

**截至审计基线 `889e9c84…`（产品文档最后更新 2026-12-14），当前 MAICut 产品并不能独立完成 EXPERIMENT-04 的任何一个完整场景（E4-A–E）。**

- 它已实际具备的是：**给定文案/口播视频 → TTS/ASR、规则排镜、时间轴/字幕编辑、B-roll素材池匹配、合规扫描、渲染、技术QC、导出**等口播视频工具链（详见 inventory §2）。
- 它**没有**的产品入口/能力：
  - G-01 brief→受众/约束→创意与方案选择；
  - G-02 自动研究/事实核查/来源台账；
  - G-03 自动脚本/故事/分镜创作（现有 `createProject` 的输入是 `script: string`，不是 brief）；
  - G-04 通用图像/视频生成、供应商路由/成本路由、素材获取（源码只有限的数字人底片 `src/ai/image-to-video.ts`）；
  - G-05 产品/人物/场景跨镜一致性检查；
  - G-06 工具候选横评/路由（现有 `scripts/model-bakeoff.ts` 只是≤8字卡文标签的小横评，不是产品能力）；
  - G-07 内容质量/盲评/事实/一致性 gate 的产品化闭环（现有QC只是技术拼装；eval基准集0/20）；
  - G-08 多场景任务/尝试/失败/成本/provenance/重复性统一闭环；
  - G-09 生成式内容权利/披露/同意的产品化审计（只有部分 asset provenance + 口型 consent）。
- **因此：当前如果按原 E4 任务书直接跑，就必须让 Harness 做创意/研究/脚本/素材生成等关键步骤。那样只能叫“Harness 协助的集成演示”，不能叫 MAICut 产品能力，不能通过 E4。**
- 本轮设计的通过/未通过不是执行结果；**不授权 P0、P1、P2**，见 [07](07_EXECUTION_ORDER_AND_NEXT_AUTH.md)。

## 1. 定义（修订）

- **MAICut 产品能力（可计入）**：该步骤由 **当前产品代码/已部署产品入口**实际执行，有运行证据（entrypoint、run id、input/output hash、版本、日志、原始结果）；人工只可提供任务输入/授权/最终决定，Harness 只可当测试驱动/记录，不可代替产品产出中间成果。
- **Harness 一次性协助（H 类，不可计入）**：会话 agent 用 shell/网页/LLM/外部工具做了某关键步骤，但该能力没有在 MAICut 产品里形成可执行流程。它只证明“agent可以协助做”，**不能计为 MAICut 产品能力，也不得升 L1–L4**。
- **外部模型/工具能力（X 类）**：图像/视频/语音/LLM/视频理解/NLE/渲染/FFmpeg 等供应商或依赖工具的能力。产品可以调用/编排，不能宣称自研或拥有底层模型。
- **人类（U 类）**：任务授权、选择/否决、真人表演/声音许可、独立评审、最终裁定。要记录，不得被写成自动化。

**判定引用优先级**：`产品实际执行的步骤 → 可计产品能力`；只有`Harness做`或`外部模型原生产出`的步骤 → 不能计产品所有。混合步骤只计产品实际负责的子部分（如“TTS流程由产品调用；声音合成是外部模型”），写清边界。

## 2. 证据等级（L0–L4只对产品原生证据；保留等级名称）

| 级别 | 含义（修订后） | 最低证据 |
|---|---|---|
| **L0 设想** | 方案/设想，未执行 | 设计文档；无执行证据；不可称已具备 |
| **L1 产品原生单次** | **通过 MAICut产品入口**完成一次完整任务，未由Harness代做关键步骤 | 成片 + 产品run日志 + 入口/版本 + 所有步骤的P/H/X/U标注；可故意选最佳例但必须标明 |
| **L2 同条件可重复** | 同brief另起≥2次产品原生干净run，无临场手改关键路径，仍达门槛 | 所有run（含失败）结果/成本；无选择性汇报 |
| **L3 新输入泛化** | 对未见过任务/约束仍可完成 | 多种未见输入 + 对照/消融 + 独立评审 |
| **L4 生产集成** | 成为可靠服务 | 可观测、回滚、权限、SLA、成本、失败率、回归集、安全合规 |

- **H 类不是 L 级别**：`H1_HARNESS_INTEGRATION_DEMO` = Harness可用多种工具拼一次结果；要单列“非MAICut产品能力”。不得写“MAICut达到L1”只要关键步骤是Harness做的。
- **产品调用外部 API 仍算产品步骤**（若该调用集成在产品代码/产品流程中并有运行证据）；**外部模型能力本身不计产品能力**，只计产品在该步骤的编排/约束/缓存/费用/重试责任。
- “L1的一次成功”不能升L2；“L2”不能当L3/L4；仍需任务范围、条件、边界、成本。
- 本轮设计本身是 **L0 / Harness design work**；没有给任何能力升到L1。

## 3. 执行责任矩阵（F-02）

### 3.1 当前事实：每关键步骤现在谁实际执行

| 步骤 | 当前实际执行者 | 产品入口/源码证据（现状） | 现在可计入 MAICut? |
|---|---|---|---|
| 读brief/受众→创意/方案选择 | **Harness（H）** | 无产品入口；`createProject`只收`script` | **否（G-01）** |
| 事实/网页研究/来源核验 | **Harness（H）** | 无产品研究流程 | **否（G-02）** |
| 脚本/故事/分镜创作 | **Harness + 外部LLM（H+X）** | 无创意脚本入口；`planDocument`只是给定句子的规则排镜 | **否（G-03）** |
| 按给定的口播/文案→TTS→规则排镜→document | **产品执行流程**；TTS模型是外部（X） | `POST /api/new-project` `src/server/http.ts:592` → `createProject` `src/pipeline/new-project.ts:93` | **仅可计“给定文案→配音/排镜”的产品子能力**，不能计brief理解/创意 |
| 口播视频导入→ASR/断句→document | 产品流程；ASR外部 | `src/server/http.ts:380` | 可计该子流程 |
| 选择/生成任意产品/人物/场景视觉素材 | **Harness + 外部模型（H+X）**；产品只有受限数字人底片 | `src/ai/image-to-video.ts:1-6,15-17`只服务口型/头像；无通用生成 | **否（G-04）** |
| 跨镜产品/人物/场景一致性 | **Harness（H）** | 无产品identity检查 | **否（G-05）** |
| 工具发现/候选横评/供应商路由 | **Harness（H）** | `scripts/model-bakeoff.ts`仅卡文横评；不是产品路由 | **否（G-06）** |
| 声音/音乐/音效获得 | 产品调用部分外部TTS/素材库；音乐生成未作为产品能力 | `new-project` TTS；BGM库；无通用音乐生成产品能力 | 仅产品实际集成的部分；不能称自研 |
| 剪辑/字幕/转场/版式/音频 | **产品** | `/api/doc/:id/...` ops `src/server/http.ts:662`; chat intents白名单 | 可计产品已实现子能力 |
| 渲染/技术QC（帧/时长/音轨/SSIM） | **产品** | `/api/render` `src/server/http.ts:1579`; `src/render/qc.ts` | 可计“技术QC”，不是内容质量 |
| 合规词/授权口型 consent/部分成本闸 | 产品部分实现；外部限制仍存在 | `src/compliance/gate.ts`；`docs/PROJECT.md` P10 | 可计已实现部分；不能当版权/事实全审 |
| 内容/受众评价、6–8人盲评 | **人类独立评（U）**/Harness组织；不是产品 | 03 rubric属于待执行设计；`scripts/eval-video.ts`基准0/20 | **否（G-07）** |
| 全流程provenance/失败/成本/重复门禁 | 设计/Harness；产品只有局部任务记录 | 产品有版本/asset provenance/费用闸，但无挑战所需统一ledger | **否（G-08）** |
| 生成式权利/披露/出镜许可审计 | 部分产品字段 + **Harness/Human** | 只有部分consent；无全场景产品审计 | **否（G-09）** |

**逐场景判定**（原任务书要求）：E4-A/B/C/D/E **当前均不能产品原生完整运行**；见 inventory §4。
**当前若有人给出“已验证MAICut会做5场景”的说法：不成立；那是把Harness工作误记在产品头上。**

### 3.2 目标/后续许可的责任矩阵（满足此表才可申请执行）

| 阶段 | MAICut产品必须自己执行（P） | Harness可做（H，且不计能力） | 外部（X） | 人类（U） |
|---|---|---|---|---|
| 输入 | 接收任务brief、约束/授权字段；保存run | 以测试驱动身份调用产品入口、记录日志；不得重写成内部brief | — | 提交brief、预算/授权 |
| 创意/研究/脚本 | 产品研究/策略/创意→脚本/分镜（若有工具，产品调用并记录） | 只能整理测试记录/做独立评审，**不得代写脚本或用LLM补创意** | LLM可被产品调用（X），但不计为MAICut自研 | 选择方向/可否决 |
| 素材 | 产品发起外部生成/获取、控制一致性、记录许可 | **不得手工生成/挑选/替换素材后称产品完成**（若做，标H1，不计） | 图像/视频/TTS/音乐供应商 | 批准/许可/选角 |
| 制作 | 产品剪辑/字幕/声音/渲染/技术QC | 运行测试、读日志、整理证据，不改产品产物 | 渲染引擎等 | — |
| 质量/受众 | 产品内置可重复的质检规则；*内容评价由独立人评，不要求产品拥有* | 组织盲评（不计产品能力） | VLM等只作辅助建议 | 独立评分/仲裁/接受 |
| 学习/记录 | 产品记录run/失败/成本/版本，可复跑 | 只能导出/分析，不能伪造通过 | — | 决定下一阶段 |

- **允许的 Harness（驱动者）**：提交/传递人工批准的 brief、调用产品API/操作产品UI、配置参数、收集 raw response/日志/时间线、调度人类评审、编制报告。
- **不允许的 Harness（伪产品）**：在运行时写创意/脚本/分镜/提示词来补产品空缺；生成/修改素材并塞回产品；用shell命令/旧脚本完成本应由产品做的流程步骤；给产品结果打“通过”却注明是Harness产出的素材；把 H1 结果写进L1–L4。
- **产品缺口就是缺口**：遇到 G-01…G-09 任一步无产品入口/实现 → 记为 `GAP_UNSUPPORTED`，该场景**不通过且不开始付费生成**；不能用Harness补后称通过。必须走下一节的最小后续验证路径。

## 4. 关键能力的执行证据（每项都要有）

### 4.1 必需字段（在上一版ledger基础上增加）

每个步骤记录：
```json
{
  "seq": 1, "stage": "brief|research|script|asset|consistency|edit|voice|render|qa|...",
  "executor": "product|external_service|human|harness",
  "product_entrypoint": "/api/... or web UI only if product owned",
  "product_build": "commit SHA/version",
  "product_run_id": "job/run/doc/version id",
  "input_refs": [{"path": "...", "sha256": "..."}],
  "output_refs": [{"path": "...", "sha256": "..."}],
  "prompt_or_params_ref": "...", "tool_model_version": "...",
  "license_or_consent_ref": "...",
  "seconds": 0, "usd": 0.0, "attempt": 1, "outcome": "accepted|rejected|failed",
  "manual_edit": "none or who/what",
  "evidence_class": "P|X|U|H",
  "counts_as_product_capability": true,
  "evidence_refs": ["path/hash/URL"]
}
```
- `counts_as_product_capability=true` **only if** `executor=product` + `product_entrypoint` + `product_build` + `product_run_id` all present + output hash + a check that no H step supplied needed intermediate. Any `H` step key can set false.
- 对于没有产品入口的步骤：`executor=harness`, `counts_as_product_capability=false`, `gap_id=G-xx`, `outcome=gaps`。

### 4.2 每项关键能力的“必须证据”

| 关键能力 | 至少需要的执行证据（产品原生才算） |
|---|---|
| brief理解/创意选择 | 产品brief入口、输入与版本、候选/拒绝理由、产品决策日志（当前无→G-01） |
| 研究/事实 | 产品research入口、来源URL/日期、claim→source映射/产品校验（无→G-02） |
| 脚本/分镜 | 产品script/shot-plan对象、版本、时间码、镜头目的（当前只有规则排镜，无创意→G-03） |
| 素材生成/选择 | 产品调用供应商的request/job id、模型版本、prompt/params、输入参考、输出hash、费用、失败/重试、许可；**不能由Harness帮生成/选完后补记** |
| 人物/产品一致性 | 产品参考sheet/一致性规则；逐镜抽帧对比结果+失败/修复记录 |
| 声音/配音 | 产品调用TTS的文本/voice参数、字符数、费用、音轨文件hash、听评结果；如用外部模型另标X |
| 剪辑/字幕/转场/渲染 | timeline/doc版本、ops、渲染job、ffprobe、QC原始输出、错误/重试 |
| 技术/内容QA | 技术QC命令/输出；内容rubric的独立评分原话/分数/分歧；不得D1–D8由制作人自评 |
| 成本/耗时/失败 | 全部run的实际计费、token/秒/张、人工时（含等待）、重试；不能用估计冒充实测 |
| 重复/泛化 | 同brief≥2次产品原生 run；新brief held-out；失败都列出；见第6节 |
| 权利/披露 | 每asset来源/许可/consent、AI/虚构标识；没有的标G-09，不做“默认合规” |

### 4.3 判定规则

1. 一个能力只有拥有 **至少一个P级步骤**，且该步骤产出被后续成片实际用到，才可有资格计产品能力。
2. 若关键步骤必须H完成，整个 end-to-end **不能计为产品能力**；可报告为 **H1 Harness integration demo**（非L级）。
3. 若 P + H 混合：报告每个P子能力（带证据+范围）；整体任务标“Harness-assisted, not product-native pass”。不得把整体写为L1+。
4. 评估/盲评本来就该由独立人类做，不算产品能力缺口，记为U；不能用U替代产品制作步骤。
5. 重复/泛化按第6节，任何声称>L1必须额外证据；本轮均未满足。

## 5. 允许 Harness / Human / External 的边界（简版）

- **Harness可以**：调用产品API/点产品UI，写入人工给定输入，整理/出示证据，组织独立评审，导出报告。
- **Harness不可以**：生成/改写 creative/script/shot list以填补产品G-01/G-03；代替产品选模型/生成素材/改片；拿外部模型demo当产品；把一次 Harness 集成演示改叫 L1。
- **外部模型可以**：按产品/获批流程生成图像/视频/语音/音乐/文字；其产物归X能力，不归MAICut自研。
- **人类可以**：给brief、授权/预算、选择方向、独立盲评、最终接受；不得将自行手工做成片当产品能力。

## 6. 可重复性与泛化（保留）

- **L2**：同brief至少 2 次独立、无关键手改的产品原生 run，记录全部结果；失败不能隐藏。
- **L3**：另给未见brief/held-out（不含之前的内容/答案）；至少多种未见输入；需要消融/对照。
- **对照**：R0单模型直出 vs 产品编排；或相同基础模型下产品流程 vs Harness；公平，不能“产品精修对对方糙稿”。
- 单纯“把同一批素材复制/抽几个seed/改文件名”不等于重复或泛化。
- 本轮 design 无 repeat run，不能升L1以上。

## 7. 防止能力归属被夸大（保留并强调）

1. 生成模型/TTS/NLE是外部，不是MAICut自研。
2. 临场提示工程/脚本救火 = H，不计。
3. 一次成功≠可重复；无证据不升级。
4. 全部失败/人工介入/旧版本保留。
5. 制作与评审分离；盲评独立。
6. **Harness≠产品**：本轮09份文档本身是Harness设计工作，不能计入产品能力。
7. **产品缺口不得“用Harness绕过后宣称通过”**：找不到入口就标 GAP_UNSUPPORTED。

## 8. 结论与最直接回答

- **“在不让Harness代替产品执行下，如何用 E4 验证MAICut真实能力？”**
  → 只有 **产品原生运行（P证据）** 的步骤才计；当前产品不具备 E4 的核心执行入口，因此当前无法进行任何 E4 场景的“产品原生完整验证”。
  → 先用最小路径补 / 验证：见 [07_EXECUTION_ORDER_AND_NEXT_AUTH.md](07_EXECUTION_ORDER_AND_NEXT_AUTH.md) §1.2 的 **PN-0 / PV-1 / PV-2**；在缺口关闭前不批准 P0/P1/P2 执行。
  → 现有产品能力可以另做**产品原生子链基线测试**（给定文案→配音→排镜→渲染），那只能证明该子链，不是 E4 通过；且本轮未授权/未执行。
- **“如果现有产品能力不足？”** → 明确指出：G-01…G-09均存在；见 inventory §2–6、05 §3.1。**不改产品代码，不绕过，不预填L级。** 最小后续路径见07。

## 9. 如果成功完成挑战，能证明什么（详见08）

**只能**说“本集成系统在特定条件/限定场景下达到门槛并各自贡献清楚”；**不能**说“MAICut通用自主/商业效果/长期可靠”。在F-02修订后，只有产品原生 P证据才有资格用于“MAICut能力”的陈述；否则一律H1。
