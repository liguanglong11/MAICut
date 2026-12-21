# 双向校验与纠错记录（可质疑的交接）

**规则**
- 任何读者（尤其 Astra）可以追加纠错；**只在表格末尾追加，不改/不删原文或旧条目**。
- 每条必须带：原始文件路径 + 行号，或 `git show <commit>` / SHA-256；说明影响和建议的更正。
- 状态：`proposed`（提出，待核） / `confirmed`（原证据确认） / `rejected`（有证据反驳） / `unresolved`（证据不足或待 Human）。
- 纠错不自动改变正式 Workbench 状态/授权；涉及 Human acceptance、review 状态或产品范围的，必须等 ChatGPT/Human 决定。
- 不要用 Harness 自评或本交接摘要作为最终事实；读原始文件。

**追加模板**

```
| C-YYYYMMDD-NN | YYYY-MM-DD | Astra | 被质疑的文档/claim（路径:行） | 原文件证据（路径:行 + SHA/commit） | 建议更正 | proposed | 待 ChatGPT/Human |
```

| ID | 日期 | 提出者 | 被质疑的 claim | 原始证据 | 建议处理 | 状态 | 裁定 |
|---|---|---|---|---|---|---|---|
| C-20261221-01 | 2026-12-21 | DeepSeek | README：Round19 已被算作 HARNESS_REPORTED | `state/rounds/MAICut-20261221-19.json` → `publication:null`, `status_history:[]`; `handoff/latest.json` → publication `4bd742c6… verified:true`; `workbench_status` 显示 Published verified | 记作**不一致**：不认定 HARNESS_REPORTED，待 ChatGPT/Human | unresolved | 待裁定 |
| C-20261221-02 | 2026-12-21 | DeepSeek | `state/current` 是 E14 当前状态 | `state/current.json`: technical_state=E14，但 `task_status` 仍 G1 四任务、`risks`/`blockers` 为 12-18 | 记录“骨架过期”，不改写；需 Workbench record 修复授权 | unresolved | 待裁定 |
| C-20261221-03 | 2026-12-21 | DeepSeek | 15/17/18 轮“已发布”是否 = HARNESS_REPORTED | 这些 round `publication.verified=true`、`status_history=[]`，并带 `publication_note: readback失败后 verified` | 区分 publication 成功与 HARNESS 状态；不要补写状态 | unresolved | 待裁定 |
| C-20261221-04 | 2026-12-21 | DeepSeek | 文档声称 “451 测试全绿” 等旧状态 | `docs/PROJECT.md` 最后更新 12-14；2026-12-21 fresh run = 535 pass/2 skip | 旧文档不能当现状；用当前实测 | confirmed-mismatch | 仅文档层 |
| C-20261221-05 | 2026-12-21 | DeepSeek | “Astra 可直接访问同一目录” | 仅验证 `wang`（uid 501）可读、目录 700；未找到 Astra app/user/进程；未实际以 Astra 身份读 | 标记 `conditional`：同 uid 则可读，需 Astra 自行验证 | unresolved | 待 Astra |
| C-20261221-06 | 2026-12-21 | DeepSeek | “self-review PASS = 已通过” | 各 E1–E14 README 标 `SELF_REVIEW_PASS`；`state` 无 CHATGPT_REVIEWED/HUMAN_ACCEPTED；6 reviews pending | 只能写 Harness 自审，不得升级 | confirmed | 仅文档层 |
| C-20261221-07 | 2026-12-21 | DeepSeek | 当前工作区是否 clean / 可安全操作 | `git status`: 2 tracked modified + 原 81 个 untracked 条目（本轮新增交接目录 8 文件后为 82 条目；file-level 前 420 → 后 428）；`handoff/latest.json` 是 Round19 latest；不要 clean | 保持未动；任何操作前先存证 | confirmed | 待后续 |

> 目前没有外部 Astra 提交的条目。Astra 若发现“历史报告与代码不一致 / 实验结果缺证据 / PRD 与能力冲突 / 旧技术决策不再合理”，请按模板追加；这是被明确允许且欢迎的。
