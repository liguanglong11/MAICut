# 04 — G1-VAL-09 / D-09 — QC + Human Acceptance / Authority Plan (R1 CANDIDATE)

**R1 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~439–458; unchanged)

- **Validation ID / decision:** G1-VAL-09 / D-09 — AcceptedTaskResult 只由 “QC + 人工验收” 产生.
- **Validation type:** **TEST + HUMAN**.
- **Purpose (original):** “验证自动 QC 只给 qcStatus、必须人工/业务验收才创建 AcceptedTaskResult；队列 done 或自动 QC 通过都不等于 accepted。”
- **Preconditions (original):** VAL-06 schema；**明确「谁有资格验收」的测试角色（执行前由 Human 指定）**；AcceptedTaskResult/status 结构存在（test-only）.
- **Method (original):** 隔离 prototype/流程：1) task 完成且自动 QC pass 但无人 acceptance → AcceptedTaskResult 数量=0；2) 人工 acceptance 以显式动作（acceptedBy、acceptedAt、理由）→ 恰好 1 条 accepted；3) 人工拒绝/驳回 → 不产生 accepted（不计成功）；4) queue done 单独→不 accepted；5) 重复提交/multiple acceptance → 只保留一条有效 accepted + 一条验收记录。核对“两列标志”流程（QC 自动 + 人工/商业 acceptance）。
- **Pass criteria (original, preserved):** 未经过人工 acceptance 的 task 的 AcceptedTaskResult 数=0；只有具名 Human 的明确 acceptance 后恰好 1 条（taskId/attemptId/outputRef/hash/acceptedAt/By/理由齐全）；QC pass 与 queue done 单独均不能让 accepted 数变 1；拒绝/驳回后 accepted 数=0 且记录 rejected；审计可追溯“谁、何时、为什么”。
- **Fail triggers (original, preserved):** 仅 QC pass/queue done 就出现 accepted；无人工也能 accepted；accepted 无归属/无理由；acceptance 不幂等产生重复结果；被拒后仍成功接受；角色不明确导致无从验收。
- **Human acceptance of result:** **Yes — Human defines the valid acceptance role/process and signs off.** **Extra authorization:** yes — test-only acceptance path/API stub.
- **Original unresolved risk:** 人工验收成本；**未定义“谁有资格验收”**；QC/验收结果与旧渲染流程无关联.

## 2. H-B04 is OPEN — Human Decision Request, split by action (R1-04)

**H-B04 remains OPEN — no acceptor/rejecter roles or named persons are designated.** This R1 does not infer project owner, administrator, operator, developer, agent or shared-token authority; no fictional names/IDs are filled. Batch B acceptance deferred this to VAL-09/D-09.

### H-B04 — questions to Human (four separate questions)

1. **Who may execute ACCEPT?** Which named Human individual(s) or exact role(s) are authorized for the explicit D-09 accept action that creates AcceptedTaskResult?
2. **Who may execute REJECT?** Which named Human individual(s) or exact role(s) are authorized for the explicit human rejection action of a SUCCEEDED candidate?
3. **Are ACCEPT and REJECT performed by the same named Human group?** Do not assume yes; Human must state whether the two allowlists are identical or separate.
4. **How are these permissions recorded and revoked?** What is the authority source, membership record, effective/revocation rule, and who may grant/revoke them?

**Candidate recommendation (NOT accepted, NOT in force):** use **separately listed named-Human allowlists** — one for ACCEPT, one for REJECT — and only if Human explicitly says they are the same may one list serve both. Each entry is an explicit `ActorRef {kind:'human', id:<stable id>}` supplied by Human. No generic role title, admin/operator/owner/developer label, shared token, service account or agent confers permission; no self-grant or inheritance. Recommended authority record per entry: action scope (`accept`/`reject`), named `ActorRef` human, grantedBy (Human), grantedAt, reviewed Human-instruction reference; revocation is by explicit Human record only, effective for later actions and does not retroactively rewrite earlier immutable records. Any change/revocation/allowlist edit is itself auditable and only Human may do it. Test-only synthetic actor IDs are fixtures and do not prove production authentication/RBAC.

**Until Human records H-B04: H-B04 = OPEN, VAL-09 = NOT RUN / NOT FULLY EXECUTABLE; VAL-10 = BLOCKED.** Candidate does not self-designate any role/list; if Human chooses role-based policy it must state exact role/membership/authentication/revocation basis.

## 3. GAP-09-01 — acceptance/rejection reason and a non-duplicating test-only AcceptanceDecision

R1 rechecked the accepted Batch B R3 model (R3 03 §2.1/§4): **`AcceptedTaskResult` has no reason field**, and **`CandidateRejection.reason` is optional** (`reason?: string`). The original CANDIDATE-02 VAL-09 pass criterion requires “acceptedAt/By/**理由齐全**” and audit “谁、何时、为什么”. An optional rejection reason cannot be treated as a mandatory guarantee, and existing models cannot by themselves provide a required rationale for ACCEPT.

This is **GAP-09-01**: still a design gap for ChatGPT/Human design review. R1 proposes a test-only, append-only audit record (not production Schema change, no production TaskAttempt field):

**`AcceptanceDecision` (candidate test-only, covers both ACCEPT and REJECT):**

| Field | Required | Constraint |
|---|---:|---|
| `decisionId` | yes | unique immutable record id; append-only |
| `taskId`, `attemptId` | yes | must be a current eligible attempt; stable identity |
| `decision` | yes | exactly `ACCEPT` or `REJECT` |
| `decidedBy` | yes | ActorRef of kind `human`, matching the H-B04 allowlist for that action |
| `decidedAt` | yes | UTC RFC3339 |
| `reason` | **yes** | **non-empty required for both ACCEPT and REJECT** — not optional (unlike CandidateRejection.reason) |
| `qcRef` / `qcHash` | yes | reference/hash of the QC snapshot (qcStatus/history); qcStatus must satisfy acceptance precondition |
| `outputRef`, `outputHash` | yes | candidate output identity; `outputHash == outputRef.sha256` |
| `acceptedResultId` | if ACCEPT | required and 1:1 with the **one** AcceptedTaskResult; must be absent for REJECT |
| `candidateRejectionId` | if REJECT | required and 1:1 with the **one existing** CandidateRejection record; must be absent for ACCEPT |
| `recordedAt` / source | yes | UTC record time and provenance of the decision event |

**Relationship / no double truth (R1-03):**

- **ACCEPT:** AcceptedTaskResult is the canonical accepted outcome; `AcceptanceDecision` is its audit record. The transaction creates one AcceptedTaskResult + one ACCEPT AcceptanceDecision; `acceptedBy/acceptedAt/qc/outputRef/hash` must agree exactly. AcceptanceDecision does not create a second accepted state.
- **REJECT:** the existing `CandidateRejection` remains the authoritative rejection effect (Task OPEN path, `candidateRejections[]`). `AcceptanceDecision` is a one-to-one audit envelope that **references** `candidateRejectionId`; it must not create a second rejection record or duplicate the rejection effect. `CandidateRejection.reason` remains optional under the accepted Batch B model and is not assumed required; the required “why” is `AcceptanceDecision.reason`. If CandidateRejection.reason is present, it must agree with the decision reason. No new state transition/source of truth is created.
- **Uniqueness/idempotency/append-only:** at most one terminal AcceptanceDecision per `(taskId,attemptId)` (and no both ACCEPT+REJECT); duplicate same decision returns the original without duplicate record; same key with conflicting outcome/fields → conflict and no overwrite. Records are append-only and immutable; no update/delete; a later correction would be a new reviewed record (no replacement policy is defined here).
- **Not H-B02 policy:** `AcceptanceDecision` does not add revocation/replacement/re-acceptance fields or semantics. H-B02 remains OPEN; Batch C will not judge business finality.

**If the reviewed candidate cannot satisfy the original “reason/audit” criterion without changing the accepted model:** mark **GAP-09-01 / BLOCKED**, not PASS and not a lowered criterion. If accepted as test-only validation model, its shape still requires ChatGPT/Human design review before VAL-09 can conclude PASS.

## 4. Candidate acceptance contract to exercise

- Automatic QC yields `qcStatus`/QC snapshot only; QC PASS without valid Human acceptance → accepted 0. Queue done/worker success → accepted 0.
- Authorized Human acceptance (per H-B04 action-specific allowlist) is an explicit action after QC PASS, current SUCCEEDED candidate, Task `AWAITING_ACCEPTANCE`; records acceptedBy/acceptedAt/reason and required references; atomically creates exactly one AcceptedTaskResult + Task ACCEPTED + acceptedResultId.
- Human rejection records no accepted; uses CandidateRejection (leader) + optional test-only AcceptanceDecision (audit) with required reason; no automatic retry.
- Duplicate/multiple/accept-vs-reject conflict: exactly one terminal outcome and at most one accepted; transaction atomic; conflict no overwrite.
- Unauthorized actors (for ACCEPT or REJECT action-specific lists) are denied, audited, no business state change.
- Accepted record **in-place immutability only** is tested: identity/content cannot be modified, overwritten or deleted. **Do not test or conclude whether business may ever revoke, replace or re-accept** — that belongs to H-B02, which remains OPEN and is outside Batch C.

## 5. Test coverage map (full fields in `06` §4)

R0 V09-01..16 remain; V09-15 is revised to record immutability only. R1 adds V09-17..24 AcceptanceDecision/reason cases and V09-25..29 action-specific authority cases (all NOT RUN).

| Group | Case IDs | Focus |
|---|---|---|
| No-acceptance paths | V09-01, 02, 03 | QC PASS alone / QC FAIL / queue done alone → accepted 0 |
| Authorized acceptance | V09-04, 13 | exactly one accepted; required fields incl who/when/why; audit |
| Authority and denial | V09-05, 06 | unlisted actor rejected and audited; missing/ambiguous actor/reason rejected; no state change |
| Human rejection / replay | V09-07, 08 | rejection record, accepted 0; old candidate cannot be accepted after reject; explicit retry required |
| Duplicate / race | V09-09, 10 | same decision idempotent; controlled interleaving leaves ≤1 accepted |
| Binding/integrity | V09-11, 12 | wrong task/attempt/status rejected; output hash/QC missing or mismatch rejected |
| Atomicity / record immutability | V09-14, 15 | precommit/after-first-write rollback; accepted record cannot be in-place modified/deleted; **no business finality judgment (H-B02 OPEN)** |
| Final audit/cardinality | V09-16 | invalid routes produce 0 accepted + audit; valid ≤1; D-09 gate |
| **R1 AcceptanceDecision/reason** | **V09-17..24** | ACCEPT & REJECT records, required reason, CandidateRejection link, optional rejection reason not assumed, consistency/no double truth, idempotency/append-only |
| **R1 H-B04 split authority** | **V09-25..29** | ACCEPT vs REJECT allowlists distinct; same group only if Human explicitly says; grant/revoke audit; no implicit role/identity |

**Gates:** VAL-09 needs VAL-06 PASS + Human accepted (satisfied by Batch B acceptance), **H-B04 resolved (all four questions)**, H-06 Batch C authorization, test-only acceptance harness authorization, GAP-09-01 review. **VAL-10 is BLOCKED behind VAL-09.** No VAL-09 case may run before H-B04; no H-B04 inference is permitted.
