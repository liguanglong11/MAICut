# 02 — G1-VAL-07 / D-07 — Outbox / Idempotency / requestId Reconciliation Plan

**R0 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~397–416)

- **Validation ID / decision:** G1-VAL-07 / D-07 — Outbox/Inbox、幂等与外部 API 超时对账.
- **Validation type:** **POC + TEST**.
- **Purpose (original):** “验证业务写与入队之间有 outbox、同一 taskId:attemptNo 幂等、外部调用 requestId 对账；且 Provider 不支持查询或幂等时标记状态未知并交人工处理，不盲目重试。”
- **Preconditions (original):** VAL-06 三对象模型/状态机已通过（至少 test-only prototype）；fake Provider 可用；临时 store/queue；VAL-14 若已完成则用其接口，否则用本地 stub。
- **Method (original):** 隔离 prototype 做故障注入：① business 写成功、入队前 crash → 恢复后 outbox 只产生 1 次入队；② 重复投递同一 taskId:attemptNo → 只 1 个 attempt/1 次副作用；③ worker 完成但写回前 crash → 重启后不重复 accepted；④ Provider 调用 timeout：带 requestId 先查/对账；fake Provider 支持查询→按结果处理，不支持查询或幂等→标记 unknown 并交人工。用 fake clock/受控 Future 控时序，记录每个 attempt 的幂等键与 requestId。
- **Pass criteria (original, preserved):** 任一注入路径后：同一 taskId:attemptNo 只有 1 个有效 attempt，副作用/渲染调用至多 1 次；最终最多 1 个 AcceptedTaskResult（且须具备后续 D-09 的有效人工 acceptance）；outbox 在 crash 后重放可恢复且不丢任务；timeout 不自动重试而是先查 requestId；无查询能力时状态显式 unknown 并等待人工；每个 attempt 记录幂等键与 requestId（可查证）。
- **Fail triggers (original, preserved):** 任一重复 accepted/重复副作用；写后入队前 crash 丢任务；timeout 直接重试；duplicate 被静默接受；unknown 被当成功或漏记；attempt 无幂等键/requestId。
- **Human acceptance of result:** No — technical result review. **Extra authorization:** yes — isolated test-only prototype/fault-injection harness requires batch authorization.
- **Known original risks (retained):** Redis 与业务存储无原子事务；外部 API 的状态未知窗口；重复生成成本。

This card cannot be weakened. The original full card remains authoritative if any shorthand here differs.

## 2. Scope and candidate contract to exercise

The exercise uses the accepted Batch B/R3 three-object model (VAL-06 PASS, 19/19, Human accepted 2026-12-16) plus a **test-only** outbox contract. Candidate shapes are for validation review, not approved production schema:

- **Outbox record (candidate):** unique `dedupeKey = taskId + ':' + attemptNo`; minimal payload `{taskId, attemptNo}`; persisted `createdAt`; delivery-attempt metadata may exist but is scheduling metadata only. Each outbox row is tied to a real `ProductionTask` / `TaskAttempt`.
- **Business-write rule:** the business-state transition that makes an attempt deliverable and the corresponding outbox row are committed in one reference-store transaction. The queue has at-least-once delivery and is not truth. Only the outbox remains the durable scheduling source.
- **Idempotency:** `taskId:attemptNo` is the attempt idempotency key. A duplicate delivery/replay must not create a second attempt or a second logical side effect. Distinct later retry attempts use a new `attemptNo`; duplicate delivery does not.
- **External call identity:** caller creates a requestId before one logical provider call, records it with the attempt/call evidence, and reuses it for any permitted lookup/retry; a new logical call gets a new requestId. requestId is not silently regenerated on timeout/lookup missing.
- **Timeout/unknown:** a timeout after send is not success. When lookup is supported, query by requestId first and handle the returned classification; when it is not supported (or lookup cannot decide), set explicit `UNKNOWN` and route to manual handling. **No automatic retry**; no accepted result from timeout/unknown.
- **Acceptance boundary:** D-07 may at most demonstrate at-most-one AcceptedTaskResult and enforce the gate; actual Accepted creation requires valid D-09 human acceptance. D-07 does not grant acceptance authority.

The candidate contract must be reviewed for whether it faithfully tests (not redesigns) D-07. The D-07 decision itself is already approved; a test failure that requires changing the decision must go to Human rather than being absorbed into the plan.

## 3. Positive / negative / fault coverage (details in `06`)

| Group | Case IDs | Focus |
|---|---|---|
| Outbox persistence & crash restoration | V07-01, 02, 03, 16, 17 | same-transaction outbox insert; crash after business commit before enqueue; queue loss; no partial outbox; relay recovery exactly once |
| Duplicate delivery / idempotency | V07-04, 05, 06, 12, 15, 18 | sequential duplicate delivery; success/awaiting/accepted not re-executed; same-key different-payload conflict; at-most-one accepted |
| Worker-completion crash & write-back | V07-07, 08 | completion before writeback crash → no duplicate accepted; success writeback before ACK → no re-execution |
| Provider timeout / requestId / unknown | V07-09, 10, 11, 13, 14 | lookup supported → same requestId; no lookup → unknown/manual; lookup returns no record → explicit unknown; requestId unique/recorded |
| Atomicity of required writes | V07-16 | pre-commit and after-first-write injected faults roll back business + outbox state; later valid path succeeds |
| Recovery loops / lost work | V07-02, 03, 17 | persistent pending outbox; repeat sweeps/restart do not lose task/duplicate rows |
| Final cardinality & D-09 gate | V07-18 | across injected paths accepted ≤1 and only via valid D-09 acceptance; queue done never accepted |

The full expected-state / permitted-write / forbidden-write / evidence fields for V07-01..18 are in `06` §2. Core expected boundaries:

- happy path: Task/Attempt exists; one outbox row; one delivery hint; attempt SUCCEEDED; at most one Accepted after a valid D-09 action;
- after any crash/duplicate/timeout path: no lost task; no second attempt for same key; no duplicate logical side effect; no accepted from UNKNOWN/timeout; missing query stays unknown/manual; all required ids recorded;
- all negative/injection cases MUST leave no partial business/outbox state.

## 4. Test environment / evidence requirements (planned, not run)

- Isolated `research/g1-batch-c/` (proposed path; not created by this plan), synthetic tasks/attempts, **temp `MAICUT_DATA` only**, fake clock/controlled future, test-only fake Provider and fake queue (existing Vitest 2.1.9, Node 20.19.5; no new dependency). Do not use production Redis/DB/data or real Provider/key.
- For O7 crash semantics, use a temp file-backed reference store reload (class P) and/or test-only subprocess stop; this is **not** database durability proof. For interleavings use deterministic scheduler/barrier (class R) — not real concurrency proof.
- Each case records: case ID, pre-state snapshot, injected action/fault point, after-state snapshot (with hashes), call/outbox log, requestId/idempotency-key evidence, expected vs actual, verdict, date/environment/commit; failures and skipped/blocked cases remain.

## 5. Known design gap to review — GAP-07-01 (requestId evidence record)

- The original VAL-07 pass criterion requires **“每个 attempt 记录幂等键与 requestId（可查证）”**.
- In the accepted Batch B R3 `TaskAttempt` model, the canonical idempotency key `taskId:attemptNo` is **derived** and requires no new stored field (R3 03 §7.2); however there is **no persisted `requestId` field or provider-call evidence record** on TaskAttempt. R3 03 explicitly says D-07 will add the full requestId/reconciliation semantics (and the accepted Batch B scope did not claim those guarantees).
- This is not a criterion to drop. Batch C must test a **candidate test-only evidence record** (for example `AttemptCallEvidence` linked to attempt, with requestId, logical call, capability, outcome/usage reference, provenance) or an otherwise reviewed equivalent. That candidate addition is **not approved** by Batch B and not a production schema change; ChatGPT/Human design review must accept its shape before a VAL-07 PASS can claim the requestId requirement.
- If no reviewed record/field can satisfy “可查证”, mark **GAP-07-01 / BLOCKED**, not PASS and not by weakening the requirement. The derived idempotency key requirement itself is not a gap.

## 5. Exit criteria and stop rules

- **PASS only if** every original VAL-07 pass criterion is met for the specified matrix with recorded evidence and no original fail trigger occurs. Otherwise mark FAIL.
- If the VAL-06 prerequisite is not accepted, or H-06 Batch C is absent, or any prerequisite is FAIL/BLOCKED: VAL-07 is **BLOCKED**, not run/PASS.
- Stop and report if: the outbox/queue semantics cannot be represented without weakening the original requirement; a real Provider/key or production storage is needed; a duplicate accepted/side effect occurs; timeout retry is automatic; unknown is treated as success; a required idempotency key/requestId is missing; or evidence is incomplete.
- No execution or implementation is authorized by this document; it remains **NOT RUN** until H-06.
