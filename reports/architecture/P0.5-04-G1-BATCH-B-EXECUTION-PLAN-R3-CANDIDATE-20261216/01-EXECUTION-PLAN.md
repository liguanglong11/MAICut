# 01 — Batch B Execution Plan (R3 CANDIDATE)

> **R3 CANDIDATE — NOT APPROVED; NOT EXECUTED.** This plan does not itself grant H-06. No validation result is claimed. R3 is a targeted revision of R2; R0, R1 and R2 are unchanged.

## 1. Objective and authority

Prepare a reviewable plan for the three Batch B validations only:

| Validation | Decision | Required outcome if later executed |
|---|---|---|
| G1-VAL-05 | D-05 | Business store owns Task / Attempt / Accepted business state; queue may be lost and is not the source of truth; queue done ≠ Accepted; design review + isolated queue-loss prototype |
| G1-VAL-06 | D-06 | Three-object model with explicit fields/identity/lifecycle; executable schema/state machine rejects invalid objects and transitions; test-only schema review |
| G1-VAL-14 | D-14 | MAICUT-owned provider interface for text/tts/asr/embedding/vision; fake-provider contract tests; no new AI SDK/gateway; Node stays 20.19.5 |

**Authority order used in this plan:** Human-accepted **CANDIDATE-02** for the detailed validation requirements → formal HDR D-05/D-06/D-14 / decision-register → current repository facts. The old Validation Plan is not used to override accepted R0 revisions. This package was requested as a preparation task; it is **not** the H-06 batch authorization.

Reference hashes (unchanged verification baseline): CANDIDATE-02 `1f6fa3…b12a`; HDR `0309e8…fcfb4`; decision-register `18afd1…facef`; Batch A report `e81418…b97f`; A-R report `c14829…d4b4`. **Validity status retained exactly as currently reported: VAL-01 BLOCKED and VAL-02 BLOCKED (A-R final; Batch A historical VAL-01 FAIL, VAL-02 BLOCKED); VAL-03 FAIL. R1 does not rejudge or change any of them.**

## 2. Why Batch B exists (problem statement)

The current repository has content/document state and multiple execution/job states, but **no approved ProductionTask / TaskAttempt / AcceptedTaskResult implementation** and no unified provider contract. Current code facts observed for this plan (read-only):

- `src/server/store.ts` (`Entry` at line 28; retention/history below) stores documents (`data/docs`, `data/history`) and versions; it has **no** Task/Attempt/Accepted object.
- `src/server/render.ts` has an in-memory `Map<string, RenderJob>` + array queue; `RenderJob` fields (lines 21–36) include `status: queued|rendering|done|failed|canceled`, `docId`, `version`, `stages`, `output`, `error`, timestamps, priority; IDs are `job_${++seq}` (line 62) and reset with the process. No attempt identity, no accepted result, no recovery.
- `src/batch/watcher.ts` polls `getJob` from that memory map and copies `j.status/output/error` into persisted `BatchItem` (`data/batches`); if `getJob` is missing it simply `continue`s. `BatchManifest` has no attempts/accepted model.
- `src/enhance/jobs.ts` / `src/enhance/queue.ts`: `EnhanceJob` carries `status`, `results`, counters and completion in one job record; its `EnhanceStore` combines job persistence with File/Redis stream enqueue/claim/heartbeat/ack (`data/enhance-jobs`, or Redis keys `maicut:enhance:*`). Queue done therefore populates job status; there is no separate Accepted object.
- No `ProductionTask`, `TaskAttempt`, `AcceptedTaskResult`, outbox, fencing or `requestId` symbols exist in `src/`.
- AI calls are provider-specific and direct: 6 local `apiKey()` wrappers; chat (`src/chat/llm.ts`), compliance (`src/compliance/adjudicate.ts`), translate (`src/text/translate.ts`) use DashScope chat completions; TTS (`src/tts/qwen.ts`), ASR WebSocket (`src/asr/realtime.ts`), embeddings (`src/assets/embed.ts`), plus image-to-video (`src/ai/image-to-video.ts`) and videoretalk (`src/ai/videoretalk.ts`) have their own request/response/retry loops. `src/ai/lipsync.ts` has a **lipsync-specific** provider interface (`LipSyncProvider`, lines 43–56), not a five-capability provider contract.
- No `@ai-sdk/*`, LiteLLM, OpenAI SDK, langchain or other AI SDK/gateway dependency found in `package.json` / `remotion/package.json` / `pnpm-lock.yaml` (at inspection). Node is 20.19.5. There are 83 `*.test.ts` files; Vitest include is `src/**/*.test.ts` + `scripts/**/*.test.ts`; ioredis-mock/zod are existing dev dependencies.

These facts are **baseline gaps**, not Batch B failures: VAL-05/06/14 have **NOT RUN**. They define what must be designed and what must not be claimed as already solved.

## 3. Scope, non-goals and mandatory boundaries

### In scope (only after H-06 execution authorization)

1. **VAL-05**: a design contract (ownership matrix, state machines, sequence diagrams, invariant list) and, only if authorized, an **isolated test-only prototype** proving a queue can be lost and work reconstructed from business state.
2. **VAL-06**: candidate TypeScript types + Zod validators + a pure state-transition checker, and Vitest schema/state tests in an isolated test-only area; no production use.
3. **VAL-14**: a contract document for five capabilities + normalized result/usage/requestId/error + fake provider contract tests in isolation; static audit inventory of current direct call sites; no real Provider call.

### Out of scope

- Any production implementation, schema/migration for real `data/docs`, changes to `src/`, build artifacts or active config.
- D-07 through D-10 (outbox/idempotency/fencing/lease/acceptance/local recovery implementation), D-15/16/17/20 (AI validation/benchmarks/auth/cost), D-11..13 content/时长/映射, P0.5-05.
- Any new database/queue framework/provider SDK/gateway; any Node version change; any dependency installation.
- Real API keys, Provider calls, production DB/Redis, customer assets, production data; Tailscale/Funnel/Serve/NAS operations.
- Changing decisions, validation standards, or repairing DOC conflicts. If a conflict is found, record it and stop that part — do not fix it silently.

### Hard boundaries for any future test-only work

- Must be clearly separated from production code and not imported by the application; proposed location is `research/g1-batch-b/` (not created by this task; path to be confirmed at execution authorization).
- Use synthetic fixtures only and a temp `MAICUT_DATA=$(mktemp -d)` or in-memory store; **never** production `data/`, production DB/Redis, real assets or credentials.
- All `fetch`/provider calls must be fake/stubbed; assert no real network call from contract tests. No Provider credential read/print in test logs.
- No new dependency; use existing Vitest, `zod`, `ioredis-mock`, TypeScript/tsx only. No `src/` edits in Batch B.
- Every test/evidence record captures date, environment, command, input hashes, result; failures remain recorded (do not rewrite).
- Each execution requires separate H-06 authorization after ChatGPT review; a candidate plan is never authorization.

## 4. Candidate design direction (for review — not approved architecture)

- **Business truth:** ProductionTask and its formal result live in a MAICUT business store. TaskAttempt records each actual operation and its evidence. AcceptedTaskResult is a separate immutable business object, created only at the future D-09 QC + acceptance gate; queue `done` never creates it.
- **Execution/queue:** queue messages carry only a task/attempt delivery reference; they are at-least-once hints. Queue loss must be recoverable from business state. Queue states are never serialized into the ProductionTask status or Accepted.
- **Three object model:** candidate fields and state machines in `03`. HDR-required responsibilities are preserved: ProductionTask (identity/goal/input refs/status/creator/priority), TaskAttempt (taskId+attemptNo, worker, lease, start/end, error, rendererVersion, cost, outputRef), AcceptedTaskResult (taskId, attemptId, outputRef, hash, acceptedAt/By, qc). Additional candidate fields (schemaVersion, revision, timestamps, IDs) are explicitly marked non-normative.
- **Provider:** MAICUT-owned five-capability contract with normalized result/usage/requestId/error; adapters own vendor details. First-phase DashScope stays direct (no gateway/SDK), Node stays 20.19.5; Batch B only defines contract + fake, not production migration.
- **R2 rejection/retry path (targeted fix):** R1 had no legal route after a human rejects a SUCCEEDED candidate: Task could return to OPEN while the latest Attempt stayed SUCCEEDED, so Reconcile would send it back to acceptance. R2 adds a minimal **CandidateRejection** append-only record on the Task and a separate explicit retry operation that creates `attemptNo+1` `PENDING` with `retryOfAttemptId`/`createdBy`. Rejection does not change the old SUCCEEDED Attempt, does not itself create an Attempt and does not auto-retry; Reconcile returns `REJECTED_AWAITING_RETRY_DECISION` for that situation and never re-dispatches the rejected result. No new TaskStatus is added. Details are in `03` §2.1/§6.3, `04` §1.3 and `05` §1.2 (V05-RJ-01..12).
- **R3 idempotent replay precedence (targeted fix):** both `rejectCurrentCandidate` and `retryRejectedCandidate` must first look up their operation-scoped idempotency key and return the original result for a matching replay before checking `expectedRevision` or business state/current-attempt guards; a same-key request with conflicting parameters returns an explicit conflict; only a genuine first request reaches a single transaction. Details in `04` §1.2.1 and `05` §1.2 (V05-RJ-13..19). No R2 semantic change.
- These are proposals to review. They do not modify the approved decisions; any change to responsibilities requires a Human decision.

## 5. Gates and sequencing

| Gate | Content | Entry | Exit / decision |
|---|---|---|---|
| **B0 (this package)** | Planning package for review only | Human instruction to prepare; accepted baseline available | ChatGPT review comments + Human decides decisions in `06`; **no execution** |
| **B1 — VAL-05 design** | Ownership matrix, states, sequence diagrams, invariants; no code | H-06 Batch B authorization; A-R completed or Human waiver (accepted-plan gate); VAL-05 design is reviewed per the approved plan | Human design review sign-off. If design pass/waiver → VAL-06 may start |
| **B2 — VAL-06 schema/state** | Candidate types/Zod validators, pure transition checker, tests (test-only) | B1 sign-off (or Human waiver) + H-06 authorization | All required schema/transition tests pass; evidence recorded |
| **B3 — VAL-14 contract/fake** | Capability contract, normalized error/usage/requestId, fake-provider contract tests, static audit | H-06 Batch B authorization; no dependency on VAL-05 completion; may run alongside B1/B2 | Contract tests pass; bypass inventory documented; H-B03 migration-exception scope/expiry/owner recorded |
| **B4 — consolidation** | Batch B report + evidence index + per-card result | B1–B3 results | ChatGPT independent review; Human decides acceptance/next gate |

**Dependency fact:** CANDIDATE-02 requires **VAL-05 design first → VAL-06** (VAL-06 precondition: D-05 design review passed or Human waiver). VAL-14 has no Batch B VAL predecessor; its contract/fake work is independent and can run in parallel once H-06 exists, but it must not modify VAL-05/06 objects or imply cross-batch approval. Every later batch still requires its own H-06 authorization.

**R1 no-extra-gate check:** R1 adds no prerequisite beyond accepted CANDIDATE-02. The B entry gate is the plan's existing `A-R complete or Human waiver + H-06 Batch B authorization`; VAL-06 still only needs VAL-05 design sign-off/waiver. ChatGPT review in this task is the requested review step, not an added approval gate. The H-B01/H-B03 items are questions inside the existing Human design review, not extra gates; H-B02 (record/business finality) and H-B04 (acceptor authority) do not block Batch B under R1.

## 6. Planned work and deliverables by validation

| Validation | Output in Batch B | What is tested later (Batch C/E) — not covered here |
|---|---|---|
| VAL-05 | Design contract: ownership matrix, Task/Attempt/Accepted states, sequence diagrams, queue-loss recovery invariants, boundary interface; optional test-only queue-loss prototype after authorization | D-07 outbox/idempotency; D-08 lease/fencing; actual durability |
| VAL-06 | Candidate field schemas + Zod/TS types, transition tables, invalid-object rejection, idempotency/uniqueness constraints; schema review sign-off | D-07/D-08/D-09/D-10 runtime enforcement; D-20 call log attribution |
| VAL-14 | Five-capability contract, normalized result/usage/requestId/error, fake provider + contract tests, static audit of legacy direct calls, Node/no-SDK check | D-15 output validation; D-16 real TTS/ASR benchmark (separate authorization); D-20 call log/cost; actual production migration |

Detailed per-validation steps, test data and failure handling are in `02`, `04`, `05`, and `06`.

## 7. Downstream hand-off (how Batch B inputs later batches)

- **Batch C (VAL-07–10):** consumes VAL-06's `taskId/attemptNo`, attempt states, terminal/immutability rules, error & unknown handling envelope, and (from VAL-05) store ownership / queue-only-delivery boundary. It still must prove outbox/idempotency, lease/fencing, QC+acceptance and local recovery; Batch B does **not** claim those. VAL-07 can use the `(taskId, attemptNo)` identity and requestId fields; VAL-08 adds lease/fencing enforcement; VAL-09 creates Accepted only after QC + human acceptance; VAL-10 uses attempt/outputRef boundaries for partial recovery.
- **Batch D (VAL-11–13):** receives stable content/version references (`InputRef` / `outputRef`) and the rule that formal acceptance pins an artifact hash; it does not receive content-layer schemas or time/mapping semantics from Batch B.
- **Batch E (VAL-15/16/20):** receives the Provider interface, normalized `requestId`/usage/error/retry semantics, and TaskAttempt/ProviderCall linkage; VAL-16 can test real TTS/ASR only under separate authorization; VAL-20 can build call-cost records on these IDs. VAL-17 is independent of Batch B (depends on VAL-11).
- **No auto-start:** B does not authorize C/D/E/F or any production migration. If a predecessor is FAIL/BLOCKED, successors must be BLOCKED per CANDIDATE-02.
- **R1 downstream precision:** VAL-06 does not validate multi-worker concurrency, lease/fencing or exactly-once; those remain VAL-07/08. The acceptance record's immutability is a data rule; business revocation/replacement is deliberately not decided by R1.

## 8. Risk, effort and Human decisions

See `06-HUMAN-DECISIONS-RISKS-EFFORT.md`. R1 retains two current Human choices: H-B01 (recommended four-state task vocabulary) and H-B03 (enumerated legacy Provider migration exception with scope/expiry/owner). H-B02 separates record immutability from business finality and is not a current decision; H-B04 (acceptor authority) is deferred to VAL-09/D-09. Test IDs, field names and test-runner details remain technical choices.

**Planning estimate at this stage:** base execution 1.0–2.0 person-days (matching CANDIDATE-02's rough 1–2 person-days) plus an explicitly labelled **review/rework buffer of 0.5 person-day** → planning envelope 1.5–2.5. This is not a promise; it excludes review latency and any future production implementation. See section 3 of `06`.

## 9. Acceptance of this plan / stop condition

This R1 plan is ready for ChatGPT review when the files are pinned and hash-checked. It is **not** an approved architecture or a validated result. After review and the Human decisions in `06`, only a separate explicit H-06 Batch B authorization may start B1–B4. After those results are reviewed, stop: no automatic Batch C/D/E/F or P0.5-05.

**No Batch B validation has been executed by this document.**
