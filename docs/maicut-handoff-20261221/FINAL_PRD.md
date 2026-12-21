# MAICut 最终产品需求文档（Stage 1 批量剪辑 MVP）

**版本**：handoff snapshot 2026-12-21（依据截至该日的仓库/GitHub/Workbench 证据重建）
**状态**：交接基准 PRD，**不是新增开发授权，也不是 Human Acceptance**
**产品负责人/独立审查方**：ChatGPT · **研发执行**：DeepSeek Harness · **最终授权**：Human

> 本文的“必须/应该”是需求判断，不代表已经获批或已经实现。已实现的事实以 `src/` 当前代码、测试、E14 报告及原始证据为准。冲突时按 `README.md` 的权威顺序处理，并在 `CORRECTIONS.md` 留证。

## 1. 产品定义

MAICut 是一套「AI 编排 + 确定性渲染 + 时间轴编辑」的视频生产工具：输入口播视频/语音/文案/素材视频/数字人，产出可编辑的 document JSON，再出片。**本地优先**，面向 Mac / Windows 的**批量视频剪辑**工作。当前阶段是 **Stage 1 批量剪辑 MVP**。

产品目标是让**真实批量视频生产可用**：脚本、素材、模板、渲染、批量任务、审核修改、导出要形成可用的生产链路。架构完美、文档完整、测试数量都不是目标本身。

## 2. 目标用户与核心场景（Stage 1）

- 核心用户：自己/内部团队持续制作短视频的创作者和小型内容团队（本地、私有素材）。
- 核心任务（JTBD）：把一批已有口播/素材/文案，用统一模板与规则排成可修改的时间线，批量渲染并交付可发布的 MP4。
- 典型流程：素材/口播导入 → ASR/时间线 → 模板/排镜 → 编辑与审阅 → 批量渲染 → 审核修改 → 导出与归档。
- 当前只承诺 Stage 1 内部本地版；Stage2 内部云、Stage3 外部 SaaS 是未来独立 gate，**不在本期**。

## 3. 范围

**In scope（Stage 1）**
- 口播视频导入与可编辑 document；字幕、TTS/ASR 的确定性连接。
- tracks/items 双层 document schema；时间轴、字幕轨、字幕/音频/视频编辑、版本历史。
- 规则/AI 辅助排镜、模板、受限刻意设计（Look/蒙版等已有能力）。
- 服务端渲染、增量/整片路径、质检、批量队列、任务取消与重启恢复。
- 本地输出与归档；避免覆盖；可重试/可恢复。
- 项目内素材、片源与原始证据的保留：内容寻址、公开表达与授权边界。
- 新视频智能：仅在**有证据支持**时以 optional structure 进入真实 ingest 链路（见 §6）。

**Out of scope（当前未授权）**
- 云端服务、SaaS、多用户、复杂分布式架构、提前引入的分布式/多进程锁。
- 付费采购、付费模型/云服务、未授权的 API 使用、发布/投放。
- 未经授权的新功能、新模型、跨阶段能力。
- Pake/PicGo/自建旧连接等已废止的交付体系；不得重新启用。
- 以架构/文档/测试数量替代真实批量生产结果。

**长期约束**：不得擅改 main、merge、创建 PR/tag；只在 Workbench 与 Human 授权内行动。最终授权权属于 Human；ChatGPT 是产品负责人/独立审查方，Harness 是执行方。

## 4. 功能需求（可验收）

### F1 输入与 ingest
- **F1.1** 必须支持口播视频上传（现有 `POST /api/ingest/video`），形成可编辑 document；必须有失败状态与原始资产保留。
- **F1.2** ASR/断句结果必须可编辑、可追踪；不得把 ASR 句数冒称镜头数（说话/镜头分离）。
- **F1.3**（E14 候选，仍由 env 开关启用）无音轨/无口播的输入可通过静音 fallback 进入 ingest；必须如实保留是否丢原音频、字幕为空等语义；**开关默认化是待决产品决策**。
- **F1.4** 长视频、不同编码/帧率覆盖是 Stage 1 必须验证项；目前仅有有限类别的 E14 HTTP 证据（25/6/2.5/6/6s）。不得宣称全量已覆盖。

### F2 Document 与数据契约
- **F2.1** document JSON 是唯一业务真值；schema 必须始终验证；旧文档兼容不能退化。
- **F2.2** `Document.structure` 是可选结构：可存 `shots/scenes` 及方法/置信度（E13 schema）；**可选结构不得被误用于声称产品具备 Scene 能力**。
- **F2.3** `structure.shots` 应来自真实检测器，而不是 ASR 句数；要有 method/confidence/版本化分析源。当前 E14 写入 shots，但所谓“source/versioned analysis”和真实 shot ID 的统一仍是待办。
- **F2.4** 必须保持时间线总时长与源一致（E14 时长为 25/6/2.5/6/6，等于源；该能力依赖 `MAICUT_INGEST_TAIL_FIX=1`，未默认）。

### F3 编辑与审阅
- **F3.1** 时间轴编辑、字幕/文档编辑、版本/撤销必须可用；编辑操作不应破坏源素材。
- **F3.2** 支持批量（多项目/多文档）任务和状态查看；保留现有作品/任务页面路径。
- **F3.3** 审核修改必须有可追溯版本；评审“内容质量”与“技术/规格 QA”必须分开（历史教训，见 FAILURES）。
- **F3.4** 本地 private-first：不得默认上传到外部服务；任何外部调用受授权/配置约束。

### F4 渲染、输出、归档
- **F4.1** 渲染队列单进程串行是当前已实现边界；任务应持久化，服务重启后未完成的任务必须 fail-closed 为 `recoveryNeeded`，不能伪成功。
- **F4.2** 完成顺序必须是：输出提交成功 → 完成态持久化 → 可选归档 → 持久化 publication；完成态未落盘时不得归档/留下未登记产物。该点已由 F-02 修复和测试 25–27 覆盖。
- **F4.3** 输出不得覆盖既有 final；归档文件名冲突时必须换名。相关测试在 `src/server/render.test.ts`、`src/server/output.test.ts`。
- **F4.4** 取消/子进程失败必须清理整个 detached 进程组（F-01 修复）；进程内单次 settle 守卫；超时 30 分钟。
- **F4.5** 不支持 windows 的 runtime 尚未经实证；产品目标是 Mac/Windows，但当前仅 macOS 环境验证；须把 Windows 验证列为有效验收，而不是口头口号。

### F5 批量与恢复
- **F5.1** 批量任务必须有排队、进度、取消、失败重试/人工恢复；当前实现基于单进程队列与 state 文件（`dataRoot()/render-jobs.json`），不是分布式队列。
- **F5.2** 重启恢复标记 `recoveryNeeded` 必须存在；完成后状态/输出/归档一致；E14 的 5 类 ingest 走真实 HTTP 初步验证通过，但长片和更多格式未验证。
- **F5.3** 必须避免“已产出文件但 state 说 failed”等矛盾；F-02 的完成态先后顺序已修，后续任何改动必须补该回归。

### F6 视频智能/结构（当前部分已验证）
- **F6.1** Node shot detector (`src/analysis/shots.ts`) 是 E10 R8 的 Node 版；E10 在 8 条真实标签上 F1 .821/.809 只是小样本，不是泛化结论。
- **F6.2** E14 五类 HTTP ingest 全部 201，shots 7/4/2/4/4 写入并读回；但**三个 env 开关未默认**，Scene 未集成，缺陷检测/修复 HTTP 闭环未接，长视频/多编码未验证。
- **F6.3** “Scene/场景、动作、运镜、主观质量、内容竞争力”的验证不足：E12 CLIP 摄影标签 33% 之类的负结果仍在；无盲评/专业评审。不得把这些说成既定能力。
- **F6.4** 任何新增分析字段要求：来源可追溯、method/confidence、可重现、失败时不伪造。

### F7 质量与验收
- **F7.1** 自动 QA、Harness 自检、GPT 独立审查、Human 接受是四种不同状态，不得互相升级。
- **F7.2** 质量验收必须有真实的失败集和对照；不能只是“没有报错/测试数量”。
- **F7.3** Stage 1 的退出标准：完成真实批量（多文档/多素材）从输入到成片并交付的端到端结果，含成功/失败可重放证据；具体批量 N、时间阈值和受众/内容质量标准仍由 ChatGPT/Human 定（当前没有正式授权）。

## 5. 非功能要求

- **本地优先**：跨网络默认最小化；不引入未授权云/SaaS。
- **安全/数据**：不要覆盖或删除用户数据；尊重原有授权/素材许可；保留原始证据；操作有恢复路径。
- **可审计**：每个结论有路径/commit/哈希；区分 Harness / GPT / Human 状态。
- **可重复**：测试、脚本、渲染可用固定命令复跑；环境切换要有证据记录。
- **可维护**：不因文档/架构优化而扩 scope；在既有范围内修 bug。
- **默认渲染**：540P/30fps（除非用户明确要求）；不能把更高分辨率当默认验收。

## 6. 当前已经验证的能力（截至 2026-12-21）

- 2026-12-21 重跑：`npm test` **535 passed / 2 skipped**，`npm run typecheck` exit 0（87 passed files / 1 skipped，88 files）。
- E14 5 类 HTTP ingest 全 201；时长 25/6/2.5/6/6；shots 7/4/2/4/4 写入 Document.structure.shots；/api/docs 的 shots 与 speechSegments 分离。
- 之前证明：渲染任务持久化/恢复、输出防覆盖、stage public 隔离、F-01 进程组清理、F-02 完成态先持久化（rounds 03/04）。
- 不能当产品原生的（Harness-only 试验）：E01–E13 的视频/内容/3D/视觉实验室、E04 E4-A 系列、E05–E13 video intelligence 等；它们多为自评，非产品原生，未获独立接受。

## 7. 已知缺口（未满足）

- G1 validation：VAL-01/02 BLOCKED、VAL-03 FAIL、VAL-09 53 BLOCKED、VAL-10 28 BLOCKED；Batch C 67 PASS / 0 FAIL / 81 BLOCKED、NOT COMPLETE（截至最新记录）。
- E14：Scene 未集成；缺陷检测/修复无 HTTP API；三个 env 开关未定产品默认；静音 fallback 丢弃音乐音轨；长视频/多编码未测；Document.structure 与真实 shot ID/versioned source 未统一；无 human validation。
- 真实批量视频的生产链端到端吞吐/单位成本/成功率尚未用正式任务定义验证。
- `docs/PROJECT.md` 与 `docs/开发计划.md` 仍停在旧状态/旧计划（12-14 / 12-03），不可当现状。
- 没有 Windows 运行证据。
- 无 Human 验收：无 CHATGPT_REVIEWED / HUMAN_ACCEPTED；6 条 review 仍 pending；WorkBench 多个 round 状态未确认。

## 8. 下一步产品验证建议（仅建议，不是授权）

**优先候选：Stage 1 真实批量视频生产端到端验证**，而不是默认 G1-T3/BATCH-T1：
用多个真实文档（≥3） + 真实素材/模板，走 新建 → 脚本 → 素材 → 推断/结构（shots/speechSegments）→ 渲染 → 批量任务 → 审核修改 → 导出，
记录成功率、端到端耗时、返工率、失败恢复与输出完整性。由 ChatGPT 写正式任务书/验收标准，Human 授权后再执行。

若需先补 E14 的衔接，候选（同样需授权）：
1. 决定 3 个 ingest env 开关是否转默认；
2. `structure.shots` 与真实 shot 身份/方法/version 对齐；
3. 对 Scene 建带标注的基准（无基准不集成）；
4. 缺陷 detect→fix→recheck 的 HTTP API 与回滚/副作用检查；
5. 长视频、更多帧率/编码的隔离测试；
6. 修静音 fallback 丢音乐音轨与人工验证。

## 9. 未决事项

- G1-T2 的 review 原文 PASS（SHA d2f15999…）曾在 12-18 修正派生记录；仍待 Human confirm-review / final acceptance；WorkBench current 的 G1 task/risk 未更新到 E1–E14。
- G1-T3 只有占位（无 acceptance），不能启动。
- VAL-01/02 BLOCKED（H-02/H-03）、VAL-03 FAIL、VAL-09/10 BLOCKED 的含义与后续处置仍需 Human。
- Round19 是否算正式完成状态（publication/status）存在冲突；不要把 `workbench_status` 显示当作 HARNESS_REPORTED。
- 全部决定/授权见 [FAILURES_AND_DECISIONS.md](FAILURES_AND_DECISIONS.md) 和 `state/decisions.jsonl`。
