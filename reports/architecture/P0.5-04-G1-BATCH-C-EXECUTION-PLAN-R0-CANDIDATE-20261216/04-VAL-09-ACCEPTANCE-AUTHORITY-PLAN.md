# 04 — G1-VAL-09 / D-09 — QC + Human Acceptance / Authority Plan

**R0 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~439–458)

- **Validation ID / decision:** G1-VAL-09 / D-09 — AcceptedTaskResult 只由“QC + 人工验收”产生.
- **Validation type:** **TEST + HUMAN**.
- **Purpose (original):** “验证自动 QC 只给 qcStatus、必须人工/业务验收才创建 AcceptedTaskResult；队列 done 或自动 QC 通过都不等于 accepted。”
- **Preconditions (original):** VAL-06 schema；**明确「谁有资格验收」的测试角色（执行前由 Human 指定）**；AcceptedTaskResult/status 结构存在（test-only）.
- **Method (original):** 隔离 prototype/流程：1) task 完成且自动 QC pass 但无人 acceptance → AcceptedTaskResult 数量=0；2) 人工 acceptance 以显式动作（acceptedBy、acceptedAt、理由）→ 恰好 1 条 accepted；3) 人工拒绝/驳回 → 不产生 accepted（不计成功）；4) queue done 单独→不 accepted；5) 重复提交/multiple acceptance → 只保留一条有效 accepted + 一条验收记录。核对“两列标志”流程（QC 自动 + 人工/商业 acceptance）。
- **Pass criteria (original, preserved):** 未经过人工 acceptance 的 task 的 AcceptedTaskResult 数=0；只有具名 Human 的明确 acceptance 后恰好 1 条（taskId/attemptId/outputRef/hash/acceptedAt/By/理由齐全）；QC pass 与 queue done 单独均不能让 accepted 数变 1；拒绝/驳回后 accepted 数=0 且记录 rejected；审计可追溯“谁、何时、为什么”。
- **Fail triggers (original, preserved):** 仅 QC pass/queue done 就出现 accepted；无人工也能 accepted；accepted 无归属/无理由；acceptance 不幂等产生重复结果；被拒后仍成功接受；角色不明确导致无从验收。
- **Human acceptance of result:** **Yes — Human defines the valid acceptance role/process and signs off.** **Extra authorization:** yes — test-only acceptance path/API stub.
- **Original unresolved risk:** 人工验收成本；**未定义“谁有资格验收”**；QC/验收结果与旧渲染流程无关联.

## 2. H-B04 is OPEN — Human Decision Request (VAL-09 precondition)

**Status: H-B04 is not resolved; no acceptor role/person has been designated.**
Batch B's accepted record deferred this question to VAL-09/D-09. It must be decided by Human **before VAL-09 can be fully executed**. This plan does not presume that any project owner, administrator, operator, developer, agent, service account or shared token has acceptance authority. No such role is authorized by this document.

### H-B04 — concise request to Human

**Question:** Which named Human actor(s) may perform the explicit D-09 acceptance action that creates `AcceptedTaskResult` (and the corresponding explicit human rejection decision for a SUCCEEDED candidate), and under what minimal authority/audit rule?

**Candidate recommendation for Human decision (not accepted, not in force):**

1. **Named-person allowlist:** authorize only one or more explicitly named Human individuals, recorded as `ActorRef {kind:'human', id:<stable id>}` in an allowlist the Human signs. The Human must supply the actual name(s)/stable id(s). A generic role label, a project-title, an administrator/operator/developer label, a shared token, a service account or an agent does **not** confer authority. The minimum viable choice is at least one named individual acceptor; nothing is inferred.
2. **Least privilege:** that authority is limited to explicit D-09 **accept** or **human reject** of a QC-PASS, current, SUCCEEDED candidate. It does not permit bypassing QC/hash/current-attempt checks, editing an accepted record, canceling tasks, granting authority to others, or changing validation/decision rules. An unauthorized attempt is rejected and audited; it must not change business state.
3. **Auditable decision:** each acceptance/rejection is an explicit action carrying the authenticated Human's `acceptedBy`/`rejectedBy` ActorRef, UTC `acceptedAt`/`rejectedAt`, a written reason, and links to taskId, attemptId, outputRef/hash, QC record and (on acceptance) the single result/decision record. Records are append-only; duplicate acceptance is idempotent/atomic with at most one AcceptedTaskResult.
4. **Human controls changes:** only an explicit later Human instruction may change the allowlist or revoke authority; no automatic inheritance or self-grant.
5. **Test-only limitation:** VAL-09 will use synthetic identity fixtures for its allowed/denied cases. Passing those tests does not establish real authentication, RBAC/SSO, production identity binding, or production acceptance implementation.

**Until Human records this decision: H-B04 = OPEN, VAL-09 = NOT RUN / NOT FULLY EXECUTABLE, VAL-10 = BLOCKED.** The candidate cannot self-designate any role or use a placeholder to circumvent this gate. If Human selects a different role-based policy, Human must state the exact role, its membership rule and authentication/audit basis; the plan will then be revised.

## 3. Separate design gap GAP-09-01 — the original “reason” requirement has no field in the accepted Batch B AcceptedTaskResult

This is a **design gap to report and review**, not a change to the original criterion and not a H-B04 policy answer:

- CANDIDATE-02 VAL-09 pass criteria require “acceptedAt/By/**理由**齐全” and audit “谁、何时、为什么”.
- The Batch B accepted candidate `AcceptedTaskResult` fields (`03-DOMAIN-MODEL-AND-RELATIONSHIPS.md`: `schemaVersion`, `resultId`, `taskId`, `attemptId`, `outputRef`, `hash`, `acceptedAt`, `acceptedBy`, `qc`) include who/when and QC findings, but **no dedicated acceptance reason field** and no separate acceptance-decision record.
- The candidate cannot silently drop “理由” nor quietly add a new production schema field. Recommended test-only review proposal: an append-only **AcceptanceDecision** audit record linked one-to-one with the decision/result, carrying `decisionId`, `taskId`, `attemptId`, `resultId?`, `decision: ACCEPT|REJECT`, `decidedBy`, `decidedAt`, `reason` (required for accept; reject reason in existing CandidateRejection could also be normalized), QC snapshot/hash references. This is a candidate addition requiring ChatGPT/Human review, not approved schema.
- If no reviewed record/field can satisfy the original “理由齐全” requirement, VAL-09 cannot be marked PASS; report **GAP-09-01 / BLOCKED**, do not weaken the criterion. No change to accepted D-09 intent or Batch B model is made here.

## 4. Candidate acceptance contract to exercise

- Automatic QC produces `qcStatus` / QC snapshot only. QC PASS without a valid Human acceptance does not create AcceptedTaskResult. Queue done/worker completion alone never creates it.
- Human acceptance is one explicit action by an authorized individual (subject to H-B04), after QC PASS and while the candidate is the current SUCCEEDED attempt and Task is `AWAITING_ACCEPTANCE`. It records acceptedBy/acceptedAt/reason and required refs/hash, and atomically creates exactly one AcceptedTaskResult + Task ACCEPTED (`acceptedResultId`). Hash must equal accepted outputRef sha256; accepted record is immutable.
- Human rejection creates no AcceptedTaskResult; it records the rejection with who/when/why and uses the Batch B `CandidateRejection`/task-OPEN path; no automatic retry.
- Repeat/multiple acceptance: exactly one valid accepted result; duplicate same decision idempotent; conflicting second decision rejected without overwrite. Accepted record is not revoked/replaced (H-B02 business finality remains outside Batch C and undecided).
- Authorization denial for non-allowlisted actors (including presumed admin/operator/etc.) must not create accepted; an audit entry records the denial.
- D-09 acceptance requires Human sign-off of the role/process and results. No acceptance by the AI/model is implied by this plan.

## 5. Test coverage map (full fields in `06` §4)

| Group | Case IDs | Focus |
|---|---|---|
| No-acceptance paths | V09-01, 02, 03 | QC PASS alone / QC FAIL / queue done alone → accepted count 0 |
| Authorized acceptance | V09-04, 13 | exactly one accepted; required fields incl. who/when/why; audit links |
| Authority and denial | V09-05, 06 | unlisted role/person rejected and audited; missing/ambiguous actor/reason rejected; no state change |
| Human rejection / replay | V09-07, 08 | rejection record, accepted 0; old candidate cannot be accepted after rejection; explicit retry required |
| Duplicate / race | V09-09, 10 | same decision idempotent; controlled interleaving of accept calls leaves at most one accepted |
| Binding/integrity | V09-11, 12 | wrong task/attempt/status rejected; output hash/QC missing or mismatch rejected |
| Atomicity / immutability | V09-14, 15 | precommit and after-first-write faults roll back accepted/task pair; accepted immutable, no revocation; no duplicate |
| Final audit/cardinality | V09-16 | all invalid routes yield 0 accepted and audit; valid route at most one; D-09 gate remains |

**Gate reminders:** VAL-09 needs VAL-06 PASS + Human accepted (satisfied by Batch B acceptance), **H-B04 resolved**, H-06 Batch C authorization, test-only acceptance harness authorization. **VAL-10 is BLOCKED behind VAL-09.** No VAL-09 case may run before H-B04 decision.
