# VAL-14 — Provider Contract Review and Static Audit (D-14)

**Batch B execution artifact (test-only contract); accepted R3 plan; 2026-12-16 (Asia/Shanghai).**
This document records the V14-01 contract review. It does not claim a production adapter or a completed Provider migration. The implemented test-only contract is `research/g1-batch-b/src/provider/contract.ts`; fake is `fake-provider.ts`.

## V14-01 — Contract review (five approved capabilities only)

`Capability = 'text' | 'tts' | 'asr' | 'embedding' | 'vision'` — **five only**. `vision.operation` refines image/video/lipsync work (`analyze-image | image-to-video | lipsync | video-retalk`); it is not a sixth capability. No vendor SDK type appears in the contract.

| Capability | Candidate request | Candidate normalized success value |
|---|---|---|
| text | `messages[] {role, content}`, optional `modelHint`, `responseFormat` | `{ text: string, json?: unknown }` |
| tts | `{ text, voice?, format? }` | `{ audio: ArtifactRef, durationSec? }` |
| asr | `{ audio: ArtifactRef | InMemoryAudio, language?, timestamps? }` | `{ text, segments?, words? }` |
| embedding | `{ texts: string[], dimensions? }` | `{ vectors: number[][] }` |
| vision | `{ operation, inputRefs: ArtifactRef[], prompt?, durationSec? }` | `{ artifacts: ArtifactRef[], metrics? }` |

Every capability takes the same `ProviderCallContext { requestId, timeoutMs, signal? }`, returns a normalized `ProviderOutcome<T>` discriminated by `status: succeeded | pending | failed`, and always echoes the caller's **requestId unchanged** for success, pending and failure. `ProviderUsage` is normalized (`unit`, optional input/output units, optional costUsd/source); it is never a vendor payload. `ProviderError` has `{code, message, retryable, delivery, providerRef?}` with allowed codes: INVALID_REQUEST, UNSUPPORTED, AUTH, QUOTA, RATE_LIMITED, PROVIDER_REJECTED, TRANSIENT, TIMEOUT, CANCELED, INTERNAL. Delivery has four labels: not_sent | maybe_sent | unknown | completed.

**Candidate normative boundaries:** adapter never silently retries after send; caller owns retry policy and keeps the same requestId for a permitted lookup/retry; timeout/ambiguous is UNKNOWN, not success/accepted; pending carries an opaque providerRef and lookup is optional; absence of lookup must remain explicit unknown/manual, not self-accept; missing usage is absent/source unknown, never fabricated; malformed requests/unsupported capabilities fail before provider invocation; caller selects providerId explicitly and never silently falls back to another provider. Vendor SDKs, gateway services, API keys and raw vendor payloads are outside the domain contract.

## V14-12 — Static direct-call audit against the accepted H-B03 exception

**Observed baseline:** acceptance of the R3 H-B03 exception and migration ownership is recorded in `01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md`. This audit is read-only; **0** paths migrated in Batch B. The exception does **not** mean “all calls use the interface”.

`grep -RIl 'dashscope' src scripts --include='*.ts'` found the following. **8 src direct-call modules + 2 scripts direct-call modules = 10 direct modules**; plus the special-purpose lipsync path; `src/server/system.ts` is a key-presence check only.

| # | Module | Capability | Observed direct call path | Disposition |
|---:|---|---|---|---|
| 1 | `src/chat/llm.ts` | text | `llmIntent()` → fetch `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions` | direct; exception scope |
| 2 | `src/compliance/adjudicate.ts` | text | `adjudicate()` → same chat-completions endpoint | direct; exception scope |
| 3 | `src/text/translate.ts` | text | `translateBatch()` → same chat-completions endpoint | direct; exception scope |
| 4 | `src/tts/qwen.ts` | tts | `synthesize()` → multimodal-generation generation + audio download | direct; exception scope |
| 5 | `src/asr/realtime.ts` | asr | `transcribePcm()` → `wss://dashscope.aliyuncs.com/api-ws/v1/inference` WebSocket | direct; exception scope |
| 6 | `src/assets/embed.ts` | embedding | `embed()` → `/compatible-mode/v1/embeddings` | direct; exception scope |
| 7 | `src/ai/image-to-video.ts` | vision / image-to-video | `imageToMotion()` → uploadTempFile + video-synthesis submit/poll/download | direct; exception scope |
| 8 | `src/ai/videoretalk.ts` | vision / video-retalk | uploadTempFile, internal submit/poll, `videoretalkProvider.create/poll()` → DashScope uploads/tasks | direct internals behind specialized `LipSyncProvider`; exception scope |
| 9 | `scripts/model-bakeoff.ts` | text (evaluation) | direct chat-completions call | direct script; exception scope |
| 10 | `scripts/tts-ab.ts` | tts (evaluation) | direct multimodal-generation and SpeechSynthesizer endpoints | direct script; exception scope |
| — | `src/ai/lipsync.ts` | vision / lipsync orchestration | `LipSyncProvider.create/poll` specialization; no direct fetch in file; calls `videoretalkProvider` | specialized interface path; exception scope; **not** the D-14 five-capability Provider |
| — | `src/server/system.ts` | config check | checks whether `DASHSCOPE_API_KEY` is configured; no network/model call | not a call site; no exception needed |

- Credential wrappers remain: six local `apiKey()` wrappers (chat, compliance, asr, tts, translate, embed) and `videoretalkApiKey()`; no secrets printed or included in this audit.
- **No direct call was removed or adapted; no new bypass was added.** The static PASS condition relies on the accepted H-B03 exception, not on migration: `PASS (exception for enumerated legacy paths; 0 migrated)`.
- **H-B03 exception fields:** owner **DeepSeek Harness**; expiry **2027-01-15 23:59 Asia/Shanghai**; no automatic renewal; scope exactly the ten direct modules + specialized lipsync path above; new direct paths are not authorized; future production migration requires independent authorization. D-14 remains: Node 20.19.5, DashScope direct first phase, no AI SDK 7/LiteLLM/gateway.
- `src/server/system.ts` checks configuration only; it is not a provider call site. `src/ai/lipsync.ts` has no direct fetch but does not use the unified five-capability interface; it is accurately included as specialized path, not described as migrated.
- No current `src` code imports the new test-only Provider interface. The only “contract/fake PASS” is test-only; it is not production migration verification.

## V14-13 — Node / dependency baseline evidence

- Node: `v20.19.5` (must stay). `package.json` SHA-256 `7b3c4545f839aa6cf6b45aceafe208c600e20507ab0db1a24f32aa9d9f3d2397`; `pnpm-lock.yaml` `522fbe05a1749b8fcb943130affa124a0e84c8c3d432a8dae102686070267090`; `remotion/package.json` `ffbb17d9c73c328a3fc7a9070220a9dbaab52aa0a645ac73f889e3d12c41132d`.
- Manifest/lock do not contain `@ai-sdk`, LiteLLM or OpenAI SDK/gateway dependency. No such packages are installed in `node_modules`. No new gateway/service is started; no new dependency installed in Batch B.
- Current direct-call file hashes are recorded in the Batch B evidence manifest; this audit reads source only and makes no network call.

## V14-14 — Domain boundary

The test-only candidate domain (`research/g1-batch-b/src/model.ts`, `store.ts`) and provider contract (`src/provider/contract.ts`) contain no `fetch`/WebSocket/vendor URL/SDK import and no credential env read; provider fake log records only capability/requestId/request hash. `src/` production files remain unchanged baseline, not newly migrated.
