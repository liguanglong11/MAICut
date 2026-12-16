# 03 — G1-VAL-08 / D-08 — Lease / Fencing Token / Retry / Dead-Letter Plan (R1 CANDIDATE)

**R1 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~418–437; unchanged)

- **Validation ID / decision:** G1-VAL-08 / D-08 — 租约 / fencing / 超时 / 重试 / 死信.
- **Validation type:** **POC + TEST**.
- **Purpose (original):** “验证 leaseOwner+leaseExpiresAt+单调递增 fencingToken；旧 worker 租约过期后不能成功写入；双 worker 并发不会重复提交；重试上限/退避/死信成立。”
- **Preconditions (original):** VAL-06 schema/状态机；VAL-07 outbox/写回契约；可用 test-only worker/store；可用 fake clock；不接真实 Redis.
- **Method (original):** 隔离 prototype 配置两个 worker A/B：1) A 取得 lease→租约过期→B 接管递增 fence；A 随后写结果必须被拒且业务状态不变；2) 双 worker 同时 claim 同一个 attempt→只一个有效 owner/一次成功写入；3) 用受控时点模拟 worker crash → 等租约过期→新 worker 接管，最终 only one accepted；4) 无效/过期/较小 fence 写入均拒绝；5) 自动重试分类（timeout/网络）次数有上限+退避；达上限→dead-letter 保留 error 原因并可人工重试。
- **Pass criteria (original, preserved):** 租约过期后的旧 worker 写入 100% 拒绝且无状态变化；新 worker 只在有效未过期 fence 下写入成功；同 attempt 并发双 worker 只有一个提交成功、无重复 Accepted；kill/接管后 exactly-once 效果（至少不重复写/接受）；重试有限次并遵守退避，超过上限进入 dead-letter 且保留原因，可人工重试。
- **Fail triggers (original, preserved):** 旧 worker 过期后仍可写；双 worker 都成功/重复 accepted；无效 fence 被接受；无限重试、无 dead-letter、丢失失败原因或丢任务。
- **Human acceptance of result:** No — technical result review. **Extra authorization:** yes — test-only worker/fence prototype and fault-injection harness.
- **Known original risks (retained):** fencing token 的生成/存储/持久性；时钟漂移；重试 Storm.
- **Original HDR requirement:** “spike：kill worker → 等锁过期 → 验证旧 worker 不能再提交；双 worker 并发同一 attempt；租约/超时测试.”

This document preserves all original requirements and fail triggers. Original wording/gates remain authoritative; “exactly-once” here is bounded by the test-only model as recorded in `06` §1.

## 2. Candidate contract to exercise

Using accepted Batch B/R3 TaskAttempt lease shape as candidate fields (not approved production schema):

- `lease = { owner, expiresAt, fencingToken }` on TaskAttempt (or equivalent test-only lease record linked to attempt). `leaseOwner + leaseExpiresAt + monotonic fencingToken` required.
- A valid write requires: attempt exists and is current; actor/owner matches; `now < expiresAt`; fencingToken equals the latest persisted grant and is strictly greater than any previously valid grant in its confirmed increment domain. Stale, missing, malformed, expired or lower/equal fencing transitions leave business state unchanged.
- Lease acquisition/renewal/transfer is compare-and-set over the attempt lease; two candidates at the same instant may not both become valid owner. The counter must survive store reload without reset/reuse (domain per §2.1).
- A new owner grant after lease expiry increments token; old owner's late result is rejected; a valid new owner may complete the attempt and reach acceptance only through D-09.
- Retry classification: transient timeout/network may be retryable under an explicit finite cap + backoff; permanent classification stops. Exhaustion → dead-letter record retaining error, reason, manual-retry entry. No infinite retry; no automatic accepted.
- Clock boundary: at `now == expiresAt` lease is expired; use controlled fake clock. Real clock skew is not validated here.

The exact data structure/implementation is a review choice; no production implementation is authorized.

### 2.1 R1-06 — fencing token increment domain (D-08 does not uniquely define it; H-C02)

The approved D-08 wording says each attempt has a monotonic fencing token and old workers must not succeed after lease expiry, but it does **not** state the domain over which “monotonic” is guaranteed. Candidate interpretations differ: per Attempt (lease generations only), per Task across all TaskAttempts/retries, per resource, or global. This affects whether a new Attempt receives a token strictly higher than all old Attempts (and whether the old token can be compared/rejected).

**R1 proposed candidate for review — NOT accepted D-08 amendment:** a **per-Task, never-reset fencing token sequence**: every lease grant across all Attempts of one Task gets a strictly greater token; token sequences of different Tasks are independent. This is the minimal candidate that makes cross-Attempt stale-worker rejection meaningful. R1 will not state that this is what D-08 already requires.

**H-C02 — Human clarification requested (D-08; OPEN):** Confirm or choose the fencing token increment domain: per-Attempt / per-Task across attempts / per-resource / global. In particular: when a new Attempt of the same Task is created, must its token be greater than all tokens ever issued for earlier Attempts of that Task, and must an old Attempt's token be rejected by the new Attempt even if the old worker recovers? Until Human records a decision, the cross-Attempt cases V08-19..24 are **conditional and cannot establish D-08 PASS on that point**; R1 uses the per-Task candidate for the planned cross-Attempt scenarios but marks them pending H-C02. If Human chooses a different domain, revise the matrix rather than claiming D-08 fulfillment.

**Required cross-Attempt scenario (R1-06; to be added to VAL-08):** old Attempt A1's Worker holds old token → create new Attempt A2 (retry) → A2 obtains a higher token → A1 Worker resumes and attempts write → old token 100% rejected → Task result/current accepted output is not overwritten by old Worker. This is the scenario mapped to V08-19..24. It is separate from the same-Attempt lease-expiry takeover in V08-02..10. If the chosen token domain cannot make this comparison meaningful, that is a design gap/H-C02 outcome, not something to assume away.

## 3. Positive / negative / fault coverage (details in `06`)

| Group | Case IDs | Focus |
|---|---|---|
| lease validity and fence baseline | V08-01, 02, 03, 06, 07, 11 | grant, token monotonicity, valid write, invalid/lower/expired/missing fence, wrong owner, exact expiry boundary |
| stale writer / takeover | V08-04, 05, 10 | A loses lease, B takes over with higher token, A late write rejected, one valid result |
| multi-worker interleavings (controlled) | V08-08, 09 | simultaneous claim → one owner; competing write → one accepted winner; deterministic scheduling only |
| atomicity / crash-safe fencing | V08-12, 13 | compare-and-set commit atomicity via injected fault; fence/token persists across reload, no reset/reuse |
| retry policy, backoff, dead-letter | V08-14, 15, 16, 17 | classification, cap/backoff, exhaustion dead-letter preserves reason/manual retry, manual retry new attempt |
| final D-09 boundary | V08-18 | invalid/stale write cannot create accepted; at most one Accepted; queue done never accepted |
| **R1 cross-Attempt fencing** | **V08-19..24** | token increment domain (H-C02); new attempt higher token; old attempt old-token write rejected; no overwrite; persistence across retry/reload |

The full expected-state/permitted-write/forbidden-write/evidence fields for V08-01..24 are in `06` §3.

## 4. Test environment / evidence requirements (planned, not run)

- Isolated test-only worker A/B, synthetic store, fake clock with explicit events, scheduler/barrier for interleavings, optional test-only child process for worker stop (no production process); temp `MAICUT_DATA`; no real Redis/Provider/key; Node 20.19.5; existing tools; no new dependency.
- **R** controlled interleaving is not real multi-thread/DB-isolation proof. **P** file reload is not real DB durability. **F** is test-only fence behavior. **T** reference-store atomicity only. These boundaries stay in every future report.
- Per-case evidence: case ID, fake-clock timeline, lease snapshots, token history/domain declaration, attempt states, write/accept counts, call log, snapshot hashes, expected vs actual, verdict, date/env/commit.

## 5. Exit criteria and stop rules

- PASS only if all original VAL-08 pass criteria and the reviewed R1 additions (including H-C02-dependent cross-Attempt cases) pass; otherwise FAIL. Fail if expired old worker can write, dual workers both succeed/duplicate accepted, invalid fence accepted, unbounded retry, missing dead-letter/reason/lost task, wrong token accepted.
- Predecessor VAL-07 not PASS, VAL-06 not accepted, H-06 missing, or VAL-07 FAIL/BLOCKED → **BLOCKED**, do not execute.
- Stop/report if real Redis/clock/scheduler/production process required, token persistence cannot be proven in the reference store, D-08 clarification unresolved, or evidence cannot distinguish S/R/P/F. Cannot satisfy H-C02: record unresolved and do not claim cross-Attempt fencing PASS.
- No execution/harness/code created; all cases NOT RUN until authorization.
