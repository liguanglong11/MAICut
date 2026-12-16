# MAICUT P0.5-04 G1 — Batch C Human Decision Record Candidate

**Record date:** 2026-12-16 (Asia/Shanghai)
**Record type:** candidate decision record on a dedicated review branch — not a merge into the HDR / accepted decision register.
**Source:** the Human task message “MAICUT P0.5-04 G1 — Batch C 决策落档与阻塞验证恢复”. The text below records only what that message formally accepted; no decision is expanded by the recorder.

## Accepted decisions (verbatim from the Human message)

1. **H-C01** — “D-07 Provider 能力采用 lookupSupported × requestIdempotent 四象限矩阵；UNKNOWN 不等于 FAILED，不自动重试。”
2. **H-C02** — “D-08 Fencing Token 按受保护写入资源维持单调递增；写入端拒绝旧 Token。”
3. **H-B04** — “ACCEPT 与 REJECT 分别配置 Human 身份白名单；校验真实身份及当前有效权限；Agent 不自动拥有审批权。”
4. **H-B02** — “AcceptedTaskResult 已接受记录不可原地修改、覆盖或删除；业务撤销、替换、重新接受流程继续 OPEN。”

## Status, scope and what remains unresolved

| ID | Acceptance status | Accepted scope | Remain unresolved / not decided |
|---|---|---|---|
| **H-C01** | **ACCEPTED** (D-07 capability clarification) | D-07 provider capability combination uses lookupSupported × requestIdempotent 4-quadrant matrix; UNKNOWN is not FAILED; no automatic retry. Applies to the 11 H-C01-dependent VAL-07 cases (V07-11, V07-19..28). | GAP-07-02 (Provider-call-level idempotency key) remains OPEN. No other D-07 rule is changed or implied. |
| **H-C02** | **ACCEPTED** (D-08 fencing-domain clarification) | Fencing token is monotonically increasing per protected write resource; write side rejects old token. Applies to the cross-Attempt VAL-08 cases and the lease/fence tests. The test fixture records the protected write resource as an explicit resource id; no global/per-worker ordering is assumed. | Token storage/transport details, clock/TTL policy and implementation are not decided. No production implementation is authorized. |
| **H-B04** | **ACCEPTED** (human acceptance-authority policy) | ACCEPT and REJECT are separately configured Human identity allowlists; verify real identity and currently valid permission; Agent is never an automatic approver. | Actual production identity roster / list administrators were not supplied; no production names or authority are invented. GAP-09-04 (permission revocation vs read/replay of historical idempotent result) remains undecided. Same-group union is not assumed; an actor needs an explicit grant for the action. |
| **H-B02** | **PARTIAL_ACCEPTED** (record-level immutability only) | AcceptedTaskResult cannot be modified in place, overwritten or deleted. Only original record-level immutability criteria are in scope (V09-15). | Business revocation / replacement / re-acceptance flow **continues OPEN**; not tested/judged. No scope expansion. |

## Boundary of this record

- H-06 Batch C test-only execution was already authorized by the previous Human instruction; it is not re-decided here.
- This record changes only the acceptance state of the four items above. **Still OPEN and not closed by this record:** GAP-07-02, GAP-09-01, GAP-09-02, GAP-09-03, GAP-09-04, GAP-09-05, GAP-10-01, and the H-B02 business revocation/replacement/re-acceptance part.
- **GAP-09-05 existence side-channel is OPEN — its residual risk is NOT accepted by this record.** No full-elimination claim, no global read rule, and no H-B04 expansion is added.
- The earlier R4 candidate plan and all previous candidate/execution reports remain unchanged. This is an additive candidate record, not a rewrite of a historical snapshot.
- No production code/schema/DB/config/dependency/environment change and no production implementation approval is implied.

**Decision record prepared — candidate only. Await independent review / formal register merge.**
