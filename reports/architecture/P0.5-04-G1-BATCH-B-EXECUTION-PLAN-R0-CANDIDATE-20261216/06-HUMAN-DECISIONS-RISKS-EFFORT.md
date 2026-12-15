# 06 — Human Decision Required, Risks, Dependencies & Effort (R0 CANDIDATE)

> **CANDIDATE. No decision below has been made or is presupposed by this plan. H-06 Batch B execution authorization is NOT granted here.**

## 1. Human Decision Required (only high-level choices)

Ordinary details (field names, code structure, test IDs, exact wording, existing test runner) are proposed technical choices and do not need a separate Human vote. The following four choices affect scope, the approval gate, or data semantics enough that Human should decide after ChatGPT review.

### H-B01 — Task/Attempt status vocabulary & acceptance guard

- **Decision content:** approve the candidate vocabulary and whether `AWAITING_ACCEPTANCE`/`EXPIRED` and attempt `UNKNOWN` are required as persisted states.
  - **Recommended (Option A):** ProductionTask = `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED | EXPIRED`; TaskAttempt = `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN`; no FAILED task state; **ACCEPTED only via D-09 QC+Human gate**; queue status is never a task/attempt state; `UNKNOWN` may not auto-retry or accept.
  - Alternative B: minimal task vocabulary `OPEN | ACCEPTED | CANCELED` only, with awaiting/expired/attempt-failed derived in UI and any UNKNOWN kept only in provider-call records. This is simpler but weakens explicit audit states and may undermine D-07's explicit manual-unknown requirement.
- **Why / recommendation:** Option A makes the D-05 boundary visible and gives D-06/D-07 a place for manual-unknown; it adds no object responsibility beyond D-06. Exact names remain reviewable.
- **If no decision:** VAL-05 design review cannot be signed off; VAL-06 enum/state-machine test is BLOCKED; C/D cannot rely on a stable status vocabulary. Architecture direction: **no change to D-05/D-06** — this clarifies their state vocabulary.

### H-B02 — AcceptedTaskResult finality / replacement policy

- **Decision content:** confirm “at most one immutable AcceptedTaskResult per ProductionTask; no revoke/replace/supersede in the candidate; a corrected result requires a new ProductionTask”.
  - **Recommended:** accept finality: unique by `taskId` and `attemptId`, append-only; no in-place changes. If later business needs approval revocation, define a new explicit decision/schema (not now).
  - Alternative: allow superseding accepted results; requires versioned supersession/revocation fields, “current accepted” pointer, audit rules and a D-06/Human decision.
- **Why:** D-09' “who accepted / why accepted” plus VAL-07's “at most one AcceptedTaskResult” and AUDIT value are clearest if acceptance is terminal; otherwise “which one is official?” becomes ambiguous.
- **If no decision:** VAL-06 unique/acceptance schema and VAL-09 acceptance boundary are BLOCKED; later audit semantics unclear. Architecture direction: **no new direction**; it is data/acceptance semantics refinement.

### H-B03 — VAL-14 legacy direct-call migration exception

- **Decision content:** with actual production migration outside Batch B (task forbids code changes), choose whether current direct-provider call sites are accepted as a **scoped, time-bound migration exception** for VAL-14's static-audit criterion.
  - **Recommended:** accept a fully enumerated legacy-call exception for this round: VAL-14 (if later authorized) validates contract + fake + static audit; exit may be PASS **only if** every current bypass is enumerated and explicitly excepted by Human. Production migration of these calls remains a separate implementation authorization.
  - Alternative 1: no exception — VAL-14 remains BLOCKED/FAIL on the static audit; a production migration must be explicitly authorized and implemented before PASS (outside this current no-production-code scope).
  - Alternative 2: authorize a production migration phase as part of a later Batch B execution authorization; would change scope/cost and require a new detail plan.
- **Known baseline sites (for enumeration; 8 provider-specific modules, six local `apiKey()` wrappers):** `src/chat/llm.ts`, `src/compliance/adjudicate.ts`, `src/text/translate.ts` (text); `src/tts/qwen.ts`; `src/asr/realtime.ts`; `src/assets/embed.ts`; `src/ai/image-to-video.ts`, `src/ai/videoretalk.ts` (vision/video); `src/ai/lipsync.ts` already uses a narrow lipsync-specific provider interface. No `@ai-sdk/*`/LiteLLM/gateway; Node 20.19.5.
- **Why:** D-14's criterion allows Human-accepted exceptions; the current task explicitly forbids production code modification. This lets the contract/fake validation be useful while keeping scope honest.
- **If no decision:** VAL-14 result cannot be determined (BLOCKED) and E VAL-15/16/20 lose their provider-interface input. Architecture direction: **no change to D-14**; it is acceptance-scope/migration sequencing, not a new gateway/SDK/Node change.

### H-B04 — Who may accept (acceptedBy authority) and separation of QC vs acceptance

- **Decision content:** designate the authorized acceptor role(s) for future D-09; confirm that an automated QC pass alone is never acceptance and the acceptedBy actor is a named human/role (system cannot self-accept).
  - **Recommended:** `acceptedBy` is a Human-designated role/person; QC is evidence; D-09 requires an explicit human contribution. Batch B uses synthetic `ActorRef` values and does not name real people.
  - Alternative: allow a defined automated acceptance policy; would need new D-09 decision, not assumed here.
- **Why:** D-09 explicitly says “who has authority to accept” precedes executions; the field `acceptedBy` cannot be tested meaningfully without that authority; D-05 says business store owns approval.
- **If no decision:** VAL-06 may still test the shape with placeholder actors, but VAL-09 cannot test a real acceptance boundary; a PASS of VAL-06 must not be misread as acceptance authority. Architecture direction: **no new direction**; governance decision.

### Proposed H-06 Batch B scope (only if Human later chooses; not granted by this plan)

> “Authorize Batch B only for VAL-05 design review (B1), VAL-06 test-only schema/state tests after VAL-05 sign-off/waiver (B2), VAL-14 test-only contract + fake provider/static audit (B3), and Batch B evidence/report (B4), on synthetic/temp data only; no production code/schema/data, no real Provider/key, no new dependency/service, no Node change; VAL-05 queue-loss prototype isolated; conclusion cannot exceed CANDIDATE-02 and must stop for ChatGPT/Human review.”

If this proposed wording is not separately authorised by Human, future test/prototype work must not start. H-06 is the authorisation gate, not a design choice.

## 2. Dependencies (technical/decision)

| Dependency | Status | Effect if absent |
|---|---|---|
| Accepted CANDIDATE-02 + formal HDR (D-05/D-06/D-14) | present; hashes recorded | baseline invalid; do not proceed |
| A-R execution/report available and Human accepts its completion or waiver | A-R report exists (execution complete; VAL-01/02 BLOCKED remain); no automatic Batch B permission | B not authorised; don't start |
| H-06 explicit Batch B authorization | **not granted** | no testing/prototypes |
| D-05 design sign-off (or Human waiver) | not done | VAL-06 cannot start; per candidate precondition |
| H-B01–H-B04 decisions | not made | status/uniqueness/migration-exception/acceptor gaps → relevant validations BLOCKED |
| Existing Vitest/zod/ioredis-mock/Node 20.19.5 | available (83 *.test.ts, local tools) | no need new dependency; if missing, do not install without authorization |
| no real Provider / network | required; fakes only | VAL-14 tests would be invalid if any real call occurs |
| Current code baseline facts in `01`/`02` | observed at main `2d250…`; not modified | if baseline changes materially, re-review before execution |
| Historical data migration | explicitly not in Batch B | do not turn validations into a data migration |

## 3. Effort estimate (planning only, not commitment)

| Work item | Person-days (approx.) | Assumption |
|---|---:|---|
| B1 VAL-05 design contract + review responses (no code) | 0.3–0.5 | read-only baseline sufficient; one review cycle |
| B2 VAL-06 schema/state tests (test-only) | 0.4–0.7 | after D-05 sign-off/waiver; reuses zod/Vitest; includes negative cases |
| B3 VAL-14 contract + fake/contract tests + audit | 0.4–0.7 | no production adapter; no real provider; existing tooling |
| B4 consolidation/evidence/consistency report | 0.2–0.3 | evidence is existing-size; not a new validation |
| Review/rework reserve | 0.2–0.3 | one substantive review cycle |
| **Total** | **1.5–2.5** | CANDIDATE-02 rough B row = 1–2 person-days; extra is review/rework buffer, not a schedule promise |

**Excluded:** production migration/implementation (incl. DashScope adapter), actual Provider tests/benchmarks (VAL-16), UI/e2e, data migration, real credentials, any dependency install, Batch C/D/E/F. Those need separate scope/estimate. Effort is not a commitment and no calendar date is set; waiting for ChatGPT/Human/authorization is outside this estimate.

## 4. Risk register (candidate)

| Risk | Impact | Mitigation / stop condition |
|---|---|---|
| Status vocabulary ambiguous / accepted too early | wrong VAL-06 schema; lock-in | H-B01 before B1/B2; pure transition tests; no queue status in task; invalid transitions rejected |
| Conflating VAL-05 proof with reliability proof | overclaim outstanding (outbox/lease) | Keep D-07/08 out; only design + queue-loss proof; pass criteria scoped; no “exactly once” claim |
| Cross-record uniqueness cannot be expressed in Zod alone | false PASS on uniqueness | Test repository/index in memory; document store-enforced invariants; negative duplicate/reference cases |
| Legacy data schema compatibility | accidental data migration/corruption | Batch B isolated new schema; no production data/migration; any adoption is later authorization |
| Provider abstraction leaks vendor details | future lock-in; D-15/16/20 brittle | Domain types no vendor; adapter owns endpoints/credentials; fake/provider-neutral tests; static import check |
| `UNKNOWN` treated as success/auto retried | duplicate spend/accept wrong result | explicit UNKNOWN test; no auto retry; D-07 lookup/manual boundary; no accepted from UNKNOWN |
| Current direct calls remain (8 modules) | VAL-14 static criterion ambiguity | enumerate all bypasses; H-B03 exception decision; don't claim migration until authorized |
| Real provider/API key accidentally used in tests | credential leak/cost | no credentials in fake; assert no network; temp data; no provider SDK installed |
| Test-only prototype leaks into production path | regression/scope creep | separate research/ test-only namespace; not imported by src; no dependency; review diff |
| Hidden assumption that accepted equality uses timestamp only | duplicate accepted/multiple truth | uniqueness by task/attempt; immutable result; atomic accepted+task transition candidate |
| Scope/estimate underestimation | delay/review failure | bottom-up 1.5–2.5 person-day; no implementation promised; stop before C/D/E/F |
| Human approval conflated with task authorization | unauthorised execution | this candidate clearly NOT approved/authorised; H-06 must be separately granted |
| Docs/decisions drift | using stale requirements | baseline hashes recorded; always re-read accepted CANDIDATE-02/HDR; old docs not normative |

## 5. Out-of-scope / what not to decide now

Do **not** ask Human to decide field naming (e.g. `goal` vs `objective`), test-runner choice, error code spelling, exact test data, source directory name or whether to use Vitest; these belong to the technical review and may be changed in a revised candidate without a decision. Do **not** expand the decision list to every implementation detail. Do **not** authorize `D-07`–`D-20`, data migration, cloud, provider spending or P0.5-05 in this discussion. The six DOC-CONFLICTs (from VAL-21 supplement) remain reported, unfixed and out of scope.

## 6. Recommended next step after ChatGPT review

1. ChatGPT independently reviews this candidate and points out gaps.
2. Human resolves H-B01–H-B04 (or records waivers/alternatives), then decides whether to grant a **separate H-06 Batch B authorization** within the proposed scope.
3. Only then: B1 (VAL-05 design) → sign-off/waiver → B2 (VAL-06) and B3 (VAL-14, can parallel) → B4 report. Stop for review. No automatic follow-on batch.
