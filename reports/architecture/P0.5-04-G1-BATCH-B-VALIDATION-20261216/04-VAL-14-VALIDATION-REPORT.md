# 04 — G1-VAL-14 Validation Report — D-14 (Batch B, executed 2026-12-16)

## Result

**G1-VAL-14 — PASS (contract/fake + H-B03 exception qualified Batch B scope) — 16/16 cases PASS.**

| Case IDs | Count | Pass | Fail | Skipped |
|---|---:|---:|---:|---:|
| V14-01..16 | 16 | 16 | 0 | 0 |

**Qualification:** VAL-14's static criterion is satisfied by a **Human-accepted migration exception for enumerated legacy call sites**, not by completed migration. **0 paths are migrated.** This report does not claim “all calls use the unified Provider interface” or that the migration is complete. H-B03 exception: **DeepSeek Harness** migration owner; **expires 2027-01-15 23:59 Asia/Shanghai; no automatic renewal**. No new bypass was added; future production migration needs separate implementation authorization.

This is test-only contract/fake evidence, not a real Provider, quality, cost or production migration validation. It is pending ChatGPT independent review and Human acceptance.

## 1. Authority and preconditions

- Human H-06 Batch B authorization 2026-12-16 (VAL-05/06/14 only); accepted R3 final plan; HDR D-14 unchanged.
- H-B03 accepted by the same direct Human decision: exact R3 enumerated legacy scope; owner DeepSeek Harness; expiry above; no automatic renewal; exception ≠ migration complete; no new direct path; future migration authorized separately. See [Human Decision and Acceptance Record](01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md).
- Node remains **v20.19.5**; no AI SDK @ai-sdk / LiteLLM / gateway dependency or service added; no dependency install.

## 2. Contract review (V14-01) and test-only implementation

Reviewed contract: [VAL-14-PROVIDER-CONTRACT-REVIEW.md](evidence/test-only-workspace/design/VAL-14-PROVIDER-CONTRACT-REVIEW.md), from R3 `04` §2. Test-only implementation: [contract.ts](evidence/test-only-workspace/src/provider/contract.ts), [fake-provider.ts](evidence/test-only-workspace/src/provider/fake-provider.ts), tests [val14.test.ts](evidence/test-only-workspace/tests/val14.test.ts).

- **Five capabilities only:** `text | tts | asr | embedding | vision`. `vision.operation` is a sub-operation, not a sixth capability. No vendor SDK type in the contract.
- Every capability accepts `ProviderCallContext {requestId, timeoutMs, signal?}` and returns a normalized discriminated outcome (`succeeded | pending | failed`) with requestId echoed; structured `ProviderError {code,message,retryable,delivery}`; normalized `ProviderUsage` when supplied; opaque `providerRef` where asynchronous.
- Timeout/ambiguous is failure with `TIMEOUT` + `maybe_sent`/unknown — not success. No automatic retry. Caller owns retry policy; same requestId retained for permitted lookup/retry. `pending`→lookup with optional providerRef; absent lookup is explicit manual/unknown. Cancel may return `CANCELED` when provable; ambiguous remains UNKNOWN. Missing usage stays absent/unknown, never fabricated. Invalid/unsupported request fails before provider invocation.

## 3. Fake-provider contract outcomes (V14-02..11, 15, 16)

| Case | Actual result | Status |
|---|---|---|
| V14-01 | Contract covers exactly five capabilities, requestId/usage/error/timeout/provided context | PASS |
| V14-02 | Scripted success for all five capabilities returns normalized value/usage and exact requestId echo; no vendor object | PASS |
| V14-03 | Distinct caller requestIds; same requestId preserved on lookup; providerRef opaque/separate | PASS |
| V14-04 | Fake TIMEOUT/maybe_sent not success; log shows no automatic second attempt | PASS |
| V14-05 | All required error categories structured (code/message/retryable/delivery); no raw vendor error; no auto retry | PASS |
| V14-06 | Explicit retry after safe failure uses same requestId; provider without lookup remains explicit pending/manual, no blind retry | PASS |
| V14-07 | pending→success and pending→failed/TIMEOUT through lookup; requestId retained; unknown lookup is structured failure | PASS |
| V14-08 | Aborted-before-invocation gives CANCELED/not_sent; ambiguous result stays failure/maybe_sent, not success | PASS |
| V14-09 | Malformed requests rejected INVALID_REQUEST and unsupported capability INVALID/UNSUPPORTED before provider call; log unchanged; no side effect | PASS |
| V14-10 | Missing usage stays absent (no `usage` property), not fabricated | PASS |
| V14-11 | fetch spy not called; fake log has capability/requestId/requestHash; no secrets | PASS |
| V14-15 | Explicit providerId selection; unsupported/unconfigured returns structured failure, no silent fallback | PASS |
| V14-16 | 16 IDs present; all five capabilities covered; no skipped/todo; timeout/canceled/pending/lookup tokens present | PASS |

## 4. Static audit V14-12/13 and boundary V14-14

**Observed baseline (read-only, no code changed):**

- 8 `src` direct-call modules: `src/chat/llm.ts`, `src/compliance/adjudicate.ts`, `src/text/translate.ts`, `src/tts/qwen.ts`, `src/asr/realtime.ts`, `src/assets/embed.ts`, `src/ai/image-to-video.ts`, `src/ai/videoretalk.ts`.
- 2 `scripts` direct-call modules: `scripts/model-bakeoff.ts`, `scripts/tts-ab.ts`.
- Specialized lipsync path: `src/ai/lipsync.ts` (special-purpose `LipSyncProvider`, no direct fetch; uses `videoretalkProvider`), accepted H-B03 exception scope but **not** the D-14 five-capability Provider and not “migrated”.
- `src/server/system.ts` is only a `DASHSCOPE_API_KEY` presence/config check, no network/model call.
- **Counts: 8 + 2 = 10 direct modules; 1 specialized path; 0 migrated.** Six local `apiKey()` wrappers and `videoretalkApiKey()` remain baseline; no secrets printed.
- The test-only Provider contract is not imported by `src/`; no production adapter exists. Static PASS = **H-B03 exception covers the enumerated legacy bypass**, not removal of bypass.
- Node `v20.19.5`; package.json/pnpm-lock/remotion/package.json contain no `@ai-sdk`/LiteLLM/OpenAI SDK/gateway; those packages are absent from `node_modules`. Hashes recorded in [VAL-14 audit](evidence/test-only-workspace/design/VAL-14-PROVIDER-CONTRACT-REVIEW.md) and the evidence manifest.
- V14-14: candidate domain/store/provider contract and fake contain no `fetch`/WebSocket/vendor URL/SDK import, no `process.env`, no `Authorization`/API key; credential and raw vendor values are not domain fields/logs.

Machine-readable inventory: [VAL-14-STATIC-AUDIT-INVENTORY.json](evidence/test-only-workspace/design/VAL-14-STATIC-AUDIT-INVENTORY.json).
V14-12 test verifies that inventory against existing files and the accepted H-B03 owner/expiry/no-renewal statement.

## 5. Boundaries and what this PASS does not mean

- Not a real Provider call (0 real network/key calls); no use of `DASHSCOPE_API_KEY`, shared key or production data. Fake-provider pass is not real provider quality/cost validation.
- Not proof of unified migration; **0 migrated**; exception expires 2027-01-15 23:59 Asia/Shanghai; owner DeepSeek Harness tracks plan/status; no auto renewal; any future production migration requires its own authorization.
- Not proof of D-15 output validation, D-16 real TTS/ASR benchmarks, D-20 call log/cost, or VAL-16/20 production qualities. No AI SDK/gateway/Node upgrade introduced.
- The actual current src direct-call surface is not modified in Batch B; the exception is bounded exactly to the enumerated list. No claim is made that “all calls go through an interface”.

## 6. Evidence

- [contract.ts](evidence/test-only-workspace/src/provider/contract.ts) · [fake-provider.ts](evidence/test-only-workspace/src/provider/fake-provider.ts) · [val14.test.ts](evidence/test-only-workspace/tests/val14.test.ts)
- [contract review/static audit](evidence/test-only-workspace/design/VAL-14-PROVIDER-CONTRACT-REVIEW.md) · [inventory JSON](evidence/test-only-workspace/design/VAL-14-STATIC-AUDIT-INVENTORY.json)
- [validation summary](evidence/validation-summary.json) · [vitest full JSON](evidence/vitest-full-results.json) · [verbose run log](evidence/vitest-full-run.log)
- [evidence index/integrity](06-EVIDENCE-INDEX-AND-INTEGRITY.md) · [Human decision record](01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md)

**VAL-14 result: PASS for the contract/fake scope, qualified by the accepted H-B03 exception; 0 migrated; awaiting ChatGPT review and Human acceptance.**
