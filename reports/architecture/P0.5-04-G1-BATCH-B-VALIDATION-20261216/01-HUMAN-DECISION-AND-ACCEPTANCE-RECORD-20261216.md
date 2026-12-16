# 01 — Human Decision and Acceptance Record — MAICUT P0.5-04 G1 — Batch B (2026-12-16)

**RECORD TYPE: archival restatement of a direct Human authorization.**
**EFFECT: H-B01 accepted, H-B03 accepted, H-06 Batch B execution authorized (VAL-05/06/14 only).**
This record does not create broader authority and does not itself claim any validation PASS.

## 1. Decision identity and source

| Field | Value |
|---|---|
| Decision owner / subject | **Human** — the project Human decision authority for MAICUT P0.5-04 G1; the instruction supplied no personal name |
| Decision date/time | **2026-12-16（Asia/Shanghai）**; instruction received in this session at the recorded time 14:57 +08:00 |
| Recorded by | DeepSeek Harness, archival transcription from the direct Human instruction (not a new independent decision) |
| Source | Direct Human task instruction: “MAICUT P0.5-04 G1 — Batch B 正式执行授权与任务指令” (2026-12-16, this session) |
| Reference plan | **P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R3-CANDIDATE-20261216**, accepted by the same instruction as the final Batch B execution plan |
| R3 published main | `d390d10effb2d920da16ea9ba4f3429fda037fad` |
| Report archive date | 2026-12-16（Asia/Shanghai） |

The Human instruction is the decision source. This file transcribes it; no signature or separately-signed instrument is claimed. The instruction was given before this validation archive was created.

## 2. Accepted final execution plan

The Human instruction states:

> “接受 P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R3-CANDIDATE-20261216 作为 Batch B 最终执行计划。”

- Accepted artifact: the 11-file R3 package at published main `d390d10effb2d920da16ea9ba4f3429fda037fad`.
- R3 includes (hashes are also in the evidence manifest): `03-DOMAIN-MODEL-AND-RELATIONSHIPS.md` SHA-256 `bd41eb264dce847829b69a37957ecbd558428f2c8b800b6ba34d2cbd4efea755`; `04-INTERFACE-CONTRACTS.md` `9c3b00e7dfdc99941dc2e3a92cb9e0834ea298d99f06d9e03c4847fba5be743b`; `05-TEST-SCENARIOS-AND-ACCEPTANCE-MATRIX.md` `e59ce8751f6b87646de277816be969e6e1ccf5ae264da6db511272b6a2f28212`.
- **Validation scope of this authorization: G1-VAL-05, G1-VAL-06, G1-VAL-14 only.**
- R3 remains the approved execution plan for this Batch B; this task does not amend its tests/criteria.

## 3. H-B01 — accepted task/attempt vocabulary and rejection/retry mechanism

The Human instruction explicitly:

> “确认 H-B01：采用 R3 定义的 ProductionTask、TaskAttempt 状态模型及拒绝/显式重试机制。”

**H-B01 is accepted** as the R3 definitions, namely:

- `ProductionTask.status`: `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED` (four states; `EXPIRED` is not a TaskStatus; no new TaskStatus in R2/R3).
- `TaskAttempt.status`: `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN`; `UNKNOWN` is attempt-only. A SUCCEEDED attempt is immutable and not acceptance.
- R2/R3 rejection/retry mechanism: Task-owned append-only `CandidateRejection`; explicit `rejectCurrentCandidate`/`retryRejectedCandidate`; new retry attempt uses `attemptNo+1`, `PENDING`, `retryOfAttemptId`, `createdBy`; Reconcile never re-dispatches a rejected SUCCEEDED answer; R3 operation-scoped idempotency lookup precedes `expectedRevision` and state/current-attempt guards, with `IDEMPOTENCY_CONFLICT` for same-key changed fields.

**Effect and boundary:** this acceptance resolves the H-B01 design-vocabulary question for Batch B and is the Human acceptance of the VAL-05 design used for the VAL-06 gate (R3 02 requires VAL-05 design sign-off before VAL-06). It does **not** by itself approve production schema/migration or future implementation; H-B02 (business revocability/replacement) remains outside this decision. No other HDR/decision is changed.

## 4. H-B03 — scoped, time-limited legacy Provider migration exception

The Human instruction explicitly:

> “确认 H-B03：接受 R3 所列 legacy Provider 调用路径的限时迁移例外。”
> “指定 DeepSeek Harness 为 Provider 迁移负责人。迁移例外有效期至 2027-01-15 23:59 Asia/Shanghai，不得自动续期。”

**H-B03 is accepted with exactly this scope (as enumerated in R3 `06`):**

- 8 `src` direct-call modules: `src/chat/llm.ts`; `src/compliance/adjudicate.ts`; `src/text/translate.ts`; `src/tts/qwen.ts`; `src/asr/realtime.ts`; `src/assets/embed.ts`; `src/ai/image-to-video.ts`; `src/ai/videoretalk.ts`.
- 2 `scripts` direct-call modules: `scripts/model-bakeoff.ts`; `scripts/tts-ab.ts`.
- The specialized lipsync path: `src/ai/lipsync.ts` + its `videoretalkProvider`/lip-sync-specific interface path, as enumerated in R3 `06` H-B03. This is not the five-capability Provider interface.
- **Migration owner: DeepSeek Harness.**
- **Expiry: 2027-01-15 23:59 Asia/Shanghai. No automatic renewal.**
- Additional Human constraints from the instruction: do not interpret this as completion of unified Provider migration; do not add new bypass call paths; future actual migration requires its own implementation authorization; Harness tracks migration plan/status.
- The exception does not change D-14 and does not weaken the VAL-14 criterion: a report must state the exception scope accurately. All calls must not be described as migrated/unified.

**Effect boundary:** R3 was accepted under the exception clause of the VAL-14 pass criterion (“0 bypass, or each bypass has a Human-accepted migration exception”). The factual inventory is checked separately by VAL-14; this record grants the exception only for the enumerated paths, not a migration completion.

## 5. H-06 — Batch B execution authorization

The Human instruction explicitly:

> “正式授权 H-06：执行 Batch B，仅限 VAL-05、VAL-06、VAL-14。”

| Item | Recorded authorization |
|---|---|
| Authorized work | G1-VAL-05, G1-VAL-06, G1-VAL-14 only |
| Authorization type | H-06 Batch B execution authorization |
| Additional scope | Writing the required validation/evidence/report documents in this isolated validation archive; test-only validation implementation as allowed by the accepted R3 plan |
| Not authorized | Batch C–F, P0.5-05, production code/schema/data/config/dependency/environment changes, real AI Provider/API Key calls, production data/assets, new gate changes/change to R3, any other VAL |
| Outcome meaning | Execution result is evidence for review; it is not production implementation completion or a future-batch authorization |

## 6. Preconditions checked when this authorization record was made

- Accepted CANDIDATE-02 and formal HDR exist at their recorded hashes (`1f6fa3…b12a` and `0309e8…fcfb4`); decision register `18afd1…facef`. Historical VAL-01 BLOCKED, VAL-02 BLOCKED, VAL-03 FAIL remain as recorded. No historical report changed.
- **A-R completed** report exists: `P0.5-04-G1-A-R-VALIDATION-REPORT-20261215.md` — A-R execution complete; VAL-01/02 BLOCKED remain; this satisfies the plan’s “A-R completed” entry condition. (No separate waiver is needed where A-R is complete.)
- **VAL-05 design acceptance:** the Human accepts R3 as the final plan and confirms H-B01 (the R3 ProductionTask/TaskAttempt states and rejection/retry mechanism). This record treats that explicit acceptance as the required D-05 design-review sign-off for VAL-06. It is not an invented sign-off; it is recorded from the same direct Human instruction.
- **H-06 granted** by the same instruction; H-B01/H-B03 accepted in it.
- **R3 baseline:** all 11 R3 files at final main `d390d10e…` were read/hash-checked before execution. R0/R1/R2 original packages remain intact.
- **Validation gate:** VAL-06 follows the accepted VAL-05 design acceptance; VAL-14 is independent of VAL-05/06 and runs under H-06. No extra gate is invented.

## 7. Execution boundaries recorded from the instruction

- No VAL outside Batch B; no Batch C/D/E/F or P0.5-05.
- No production business code, DB schema, real business data or production config changes.
- No real AI Provider call, shared API Key use, real customer assets or production data.
- No new dependencies/services/environment modifications, no Tailscale/Funnel/Serve/NAS/network changes.
- No modifying G1 HDR, decision-register, original Validation Plan, CANDIDATE-02, Batch A or historical results; no modifying the accepted R3 plan/tests.
- Failed/unverifiable items must be BLOCKED/NOT VERIFIED; never simply assumed PASS; test pass is not production implementation completion.
- Evidence must include raw records, environment/commands/hashes, decision archive, completion report and follow-up blockers.
- Publication only through the MAICUT PicGo workflow; no alternative Git push/GitHub CLI/SSH path. After Batch B, stop and wait for ChatGPT review/Human decision.

**END OF DECISION / ACCEPTANCE RECORD — effective scope is Batch B (VAL-05/06/14) only.**
