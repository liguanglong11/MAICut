# 03 — G1-VAL-08 / D-08 — Lease / Fencing Token / Retry / Dead-Letter Plan

**R0 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**

## 1. Accepted original requirement (CANDIDATE-02 §5, lines ~418–437)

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

This document preserves all of the above. Original wording/gates remain authoritative; this plan does not redefine “exactly-once” to a stronger claim than isolated evidence supports.

## 2. Candidate contract to exercise

Using the accepted Batch B/R3 TaskAttempt lease shape as candidate fields (not new approved production schema):

- `lease = { owner, expiresAt, fencingToken }` on the TaskAttempt (or equivalent test-only lease record linked to attempt). `leaseOwner + leaseExpiresAt + monotonic fencingToken` are required.
- A valid write to an attempt requires all: attempt exists and is current; actor/owner matches; `now < expiresAt`; fencingToken equals the latest persisted grant and is strictly greater than any previously valid grant. Stale, missing, malformed, expired or lower/equal fencing transitions must leave business state unchanged.
- Lease acquisition/renewal/transfer is a **compare-and-set** over the attempt's lease; two candidates at the same instant may not both become valid owner. The fencing counter must survive store reload and never reset/reuse for an attempt.
- A new owner grant after lease expiry increments the token; an old owner's late result (even if it carries the old token) is rejected. A valid new owner may complete the attempt and reach acceptance only through D-09.
- Retry classification is candidate policy: transient timeout/network failures may be retryable under an explicit finite retry limit with backoff; permanent classification stops. Exhaustion → dead-letter record retaining error, reason and manual-retry entry. No infinite retry; no automatic accepted.
- Clock boundary: at `now == expiresAt` the lease is expired; use controlled fake clock. Real clock skew is not validated by this plan.

The exact data structure/implementation is a review choice; no production implementation is authorized.

## 3. Positive / negative / fault coverage (details in `06`)

| Group | Case IDs | Focus |
|---|---|---|
| lease validity and fence baseline | V08-01, 02, 03, 06, 07, 11 | grant, token monotonicity, valid write, invalid/lower/expired/missing fence, wrong owner, exact expiry boundary |
| stale writer / takeover | V08-04, 05, 10 | A loses lease, B takes over with higher token, A's late write rejected, takeover leaves one valid result |
| multi-worker interleavings (controlled) | V08-08, 09 | simultaneous claim → one owner; competing write → one accepted winner; deterministic scheduling only |
| atomicity / crash-safe fencing | V08-12, 13 | compare-and-set commit atomicity with injected fault; fence/token persists across reload, no reset/reuse |
| retry policy, backoff, dead-letter | V08-14, 15, 16, 17 | classification, cap/backoff, exhaustion dead-letter preserves reason/manual retry, manual retry is new attempt |
| final D-09 boundary | V08-18 | invalid/stale write cannot create accepted; at most one Accepted; queue done never accepted |

The full expected-state / permitted-write / forbidden-write / evidence fields for V08-01..18 are in `06` §3. Mandatory observations: after any stale-write or expiry path there must be **zero state change** and **zero accepted record change**; the only successful writer is the current valid owner with the highest current fence; final accepted count after a takeover is ≤1 and only through valid D-09 acceptance.

## 4. Test environment / evidence requirements (planned, not run)

- Isolated test-only worker instances (two, A/B) on a synthetic store; fake clock with explicit time events; test-only scheduler/barrier for interleavings; optional Node child process to represent a worker stop (no production process killed); temp `MAICUT_DATA`; no real Redis/Provider/key. Node 20.19.5, existing Vitest/Zod/TypeScript tools; no new dependency.
- **Class R** (controlled interleaving) is not real multi-thread/DB-isolation proof. **Class P** file reload is not real database durability/crash proof. **Class F** is a test-only lease enforcement behavior, not production fencing implementation. Every result must carry this boundary.
- Each case records: case ID, fake-clock event timeline, lease snapshot before/after, fence token history, attempt state, write/accept counts, call log, hash of snapshots, expected vs actual, verdict, date/environment/commit.

## 5. Exit criteria and stop rules

- PASS only if all original VAL-08 pass criteria are met with recorded fault-injection evidence and no original fail trigger occurs. Fail if an old worker can write after lease expiry; dual workers both succeed/duplicate accepted; invalid fence accepted; unbounded retry; dead-letter or error/loss of task; wrong token accepted.
- If VAL-06 is not accepted or VAL-07 is not PASS (or H-06 missing): **BLOCKED** — do not execute. Do not skip lease/fence proof in order to reach VAL-10.
- Stop and report if a real Redis/clock/scheduler or production process would be required, if token persistence cannot be proven in the reference store, if a plan ambiguity would require changing D-08, or if evidence cannot distinguish S/R/P/F classes.
- No execution, harness or code is created by this plan; all cases remain NOT RUN.
