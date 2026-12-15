# 07 — Consistency Check against Accepted CANDIDATE-02 / HDR (R3 CANDIDATE)

> **R3 CANDIDATE preparation only — no validation result, no approved architecture.** This check asks whether the proposed Batch B plan follows the accepted baseline. It does not re-adjudicate D-05/D-06/D-14/D-09. It verifies R3 (including retained R1/R2 changes) preserves all accepted obligations and introduces no new blocker.

## 1. Baselines checked

| Source | SHA-256 | Use |
|---|---|---|
| `P0.5-04-G1-TECHNICAL-VALIDATION-PLAN-R0-REVISED-CANDIDATE-02.md` | `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a` | accepted validation requirements |
| `P0.5-04-G1-HUMAN-DECISION-RECORD.md` | `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4` | formal D-05/D-06/D-14 decisions |
| `P0.5-04-decision-register.csv` | `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` | requirements/risk/human status |
| `P0.5-04-G1-BATCH-A-VALIDATION-REPORT.md` | `e81418b06b2215d3d43bf1edbc1136ee40690dedd7c0418ae751d3c66573b97f` | Batch A history check (no 05/06/14 results) |
| `P0.5-04-G1-A-R-VALIDATION-REPORT-20261215.md` | `c148299d01dd93397d148c230e270a814ae69d6e2ff1c92b2a7b48e25982d4b4` | Batch B not started; no later authority created |

R2 published baseline `origin/main` `7e6397b3fbbac8e221284977a5f3325ffecf3c77` is the R3 preparation start; local HEAD `be24efa5261b88ae700072608dd5da3eddfc460a`; Node 20.19.5; no production data/Provider called. `docs/PROJECT.md`/`docs/deployment.md`/`docs/安全与健壮性审计-20261214.md` hashes remain those in the earlier Documentation Review Supplement; six DOC conflicts were not repaired here.

## 2. Requirement-to-plan matrix

| Accepted requirement | Proposed plan location | Consistency verdict |
|---|---|---|
| VAL-05 is **DOC/DESIGN + POC**, behavior subject to design review, not new production | `01` §3–5; `02` VAL-05; `05` §1 | Conforms. Plan does not execute or claim a result. |
| VAL-05 design first → D-06 (VAL-06 precondition: D-05 design review passed or Human waiver) | `01` §5; `02` VAL-06 preconditions; `06` dependencies | Conforms. B1 sign-off/waiver is an explicit gate; no VAL-06 start before it. |
| D-05: business storage owns Task/Attempt/Accepted business state, approval, formal result; queue is only scheduling/delivery | `01` §4; `03` §5–7; `04` §1 | Conforms. Queue is candidate-only delivery hint; no queue status is a business status; accepted via D-09 gate. |
| Queue may be lost; unfinished tasks must rebuild from business state; queue done ≠ Accepted | `04` §1.3–1.4; `05` V05-DOC-02/03, V05-POC-01,05,06,10–12 | Conforms as design/POC proposal; **not executed**. R1-01 adds the explicit Task+Attempt state-combination decision matrix: only OPEN+PENDING gets DispatchHint; SUCCEEDED/awaiting acceptance is not re-executed; ACCEPTED is preserved; UNKNOWN is manual; FAILED needs explicit retry-policy new Attempt. Explicitly assigns outbox/fencing to D-07/D-08, not falsely claimed. |
| D-06 ProductionTask required concepts: id, objective, input refs, status, creator, priority | `03` §2 (taskId/goal/inputRefs/status/createdBy/priority) | Conforms. Names are candidate; all HDR concepts present. |
| D-06 TaskAttempt required concepts: taskId+attemptNo, worker, lease, start/end, error, rendererVersion, cost, outputRef | `03` §3 (`taskId`, `attemptNo`, `workerId`, `lease`, `startedAt/finishedAt`, `error`, `rendererVersion`, `cost`, `outputRef`) | Conforms. Candidate field structure may change in review; no HDR field is dropped. |
| D-06 AcceptedTaskResult required concepts: taskId, attemptId, outputRef, hash, acceptedAt/By, qc result | `03` §4 (plus candidate `resultId`/`schemaVersion`); unique task/attempt; record immutable | Conforms. R1-04 separates record immutability (candidate) from business revocation/replacement (not decided, outside Batch B). It does not alter D-06/D-09. |
| VAL-06 pass: invalid schemas/transitions 100% rejected; unique/ref constraints; unit tests pass; field map HDR | `03` §7; `04` §1.2; `05` V06-01..19 | Conforms. Cross-record uniqueness explicitly tested at repository boundary, not falsely attributed to Zod alone. R1-02 limits claims to data-level uniqueness/sequential duplicate handling; no multi-worker/lease/fencing/exactly-once proof claimed. R1-06 leaves acceptor authority to VAL-09. |
| D-09: AcceptedTaskResult only from QC + Human acceptance; accurate attribution; acceptance authority | `03` §4 (qc/acceptedBy fields); `02` VAL-06 boundary; `06` H-B04 deferral | Conforms. VAL-06 tests acceptedBy field/type/reference only; who may accept is deferred to VAL-09/D-09, not presumed. R1-04 does not define revocation/replacement and does not change D-09. |
| VAL-14: five capabilities text/tts/asr/embedding/vision; unified result/usage/requestId/error; async/timeout/signal; fake provider | `04` §2; `05` V14-01..16 | Conforms as contract draft. Candidate `vision.operation` sub-kinds are within the five capability slots. |
| D-14: Node 20.19.5; existing DashScope direct first phase; no AI SDK 7/LiteLLM gateway; no Node upgrade | `01` §3/§7; `02` VAL-14; `06` H-B03; `04` §2.4 | Conforms. No new SDK/gateway/Node change proposed; existing direct calls remain baseline until separate authorization. |
| VAL-14 pass: all calls via interface (0 bypass or Human-accepted migration exception); static audit | `02` VAL-14; `05` V14-12,14; `06` H-B03 | Conforms conditionally: no false claim of full migration. H-B03 must decide the exception; otherwise status BLOCKED, not PASS. |
| No production code/data changes in this task; prototypes only test-only; no new deps/Node/Provider | `00`; `01` §3; `02` each card; `05` §5; `06` §3 | Conforms. Current package only writes candidate docs; no tests/implementation. |
| CANDIDATE-02 status: VAL-05/06/14 are NOT RUN (Batch B not started); prior Batch A/A-R history unchanged | `00` status; `01` §2; this document §1 | Conforms. **VAL-01 BLOCKED and VAL-02 BLOCKED remain as A-R reported; VAL-03 FAIL remains; Batch A VAL-01 FAIL is history.** R1 neither changes nor promotes them. |
| Downstream: VAL-14 → 15/16/20; VAL-06 input to 07–10 etc. | `01` §7; `03` §8; `04` §1/2 | Conforms with "input only, not validated." No downstream batch authorized. |
| Human acceptance required for each card; extra authorization for test-only prototype/schema/interface | `01` §5; `02`; `06` H-B01/H-B03 and H-06 prose | Conforms. H-B01/H-B03 are existing design-review questions, not new gates; H-B02/H-B04 do not block Batch B. This package explicitly not approval/authorization. |

## 3. HDR do-not-change checks

| HDR direction | Candidate check | Verdict |
|---|---|---|
| Do not change ProductionTask/TaskAttempt/AcceptedTaskResult responsibilities; accepted result is a business object, not job state | `03` retains object roles; accepted candidate is a separate immutable record; queue done cannot create it | No change; candidate fields/extras explicitly marked |
| Do not use a different queue framework/architecture (D-05 only separates boundary; does not choose BullMQ/Temporal) | Plan chooses no new queue framework; only conceptual hint/reconciler; no dependency | No new architecture choice |
| Do not change Node or introduce AI SDK/LiteLLM/gateway (D-14) | No such dependency; Node 20.19.5; contract uses existing TS/Vitest/zod | Conforms |
| Do not change validation requirements or make Human decision to avoid failure | Plan reuses original criteria; `06` H-B01/H-B03 only are current design/interface questions; no pass criterion weakened; no extra gate added | Conforms |
| Do not implement production during Batch B (task scope); isolate prototype | `01` §3 boundaries; `05` §5; no test/code exists from this task | Conforms |
| Do not alter historic validation results | current references; all Batch B NOT RUN; R1 preserves VAL-01/02 BLOCKED and VAL-03 FAIL exactly | Conforms |
| No automatic next batch / P0.5-05 | `00` stop; `01` §5/§9; `06` §6 | Conforms |

## 4. Conflicts / gaps found in current repository (recorded only; no fix)

These are **baseline gaps** consistent with an unexecuted Batch B, not a change to an accepted decision. They must be reported in a future VAL-05/06/14 execution report; they are not repaired by this planning task.

1. **No domain objects**: grep finds no `ProductionTask`, `TaskAttempt`, `AcceptedTaskResult`, outbox, fencing or requestId in `src/`. The three-object schema is entirely candidate.
2. **Render execution is process-local**: `src/server/render.ts` Map + array queue + `job_${++seq}`; no attempt, no persistence/recovery; `src/batch/watcher.ts` reads `getJob` and copies status into persisted `BatchItem` (absence skipped). This is the concrete D-05 gap.
3. **Enhance job conflates job state and queue**: `src/enhance/jobs.ts`/`queue.ts` store EnhanceJob status/results in File/Redis job records alongside stream enqueue/claim/heartbeat; no accepted-result object; `EnhanceStore` also includes queue functions. The candidate design treats it as legacy execution baseline, not new truth.
4. **No uniform Provider boundary**: R1 inventory finds 10 direct call modules (8 src + 2 evaluation scripts), six local `apiKey()` wrappers plus `videoretalkApiKey()`, plus the specialized lipsync `LipSyncProvider` path; timeouts/poll loops are ad hoc; no unified requestId/usage/error. `src/server/system.ts` only checks credential presence. Expected baseline for VAL-14; not a result yet.
5. **No AI SDK/gateway/Node violation**: current Node is 20.19.5 and package manifests contain no `@ai-sdk/*`, LiteLLM or gateway dependency. This is consistent with D-14; no new dependency installed.
6. **Legacy data shape**: existing `Entry`/document store, `BatchManifest`, `EnhanceJob` have no Task/Attempt/Accepted fields. Batch B does not migrate them; future migration is explicitly separate.
7. **Earlier approvals are for decisions, not this plan**: HDR/decision-register record D-05/D-06/D-14 as approved decisions, but **no Batch B validation result exists and no H-06 execution authorization is granted by them**. Validations remain NOT RUN.

No conflict was found that requires reopening D-05, D-06, or D-14. If a reviewer interprets one of the candidate extensions (status vocabulary, finality, migration exception) differently, the item goes to Human (`06`) as a decision — it does not silently alter the approved baseline.

## 5. Non-normative candidate extensions flagged for review

- **R1 four-state candidate TaskStatus** `OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED` (no `EXPIRED` status); `AttemptStatus` adds `UNKNOWN`; candidate `revision`/`schemaVersion`/`resultId` fields; accepted uniqueness; `deadlineAt` is only an optional guard/attribute; `workerId`/lease shape. These are proposals, not approved schema and not changes to D-06 duties. `06` H-B01 records the one current vocabulary decision; H-B02 is no longer a current decision (record immutability vs business finality separated).
- `AcceptedTaskResult` requires `qc.status=PASS` and an explicit actor field; aligns with D-09 field shape, but actual acceptor authority is deferred to VAL-09/D-09 (H-B04 no longer a Batch B blocker). No acceptance implementation is claimed. R1-04: record immutability is candidate; business revocation/replacement is not decided and outside Batch B.
- `Provider` contract's `vision.operation` vocabulary and exact normalized value shapes are candidate; only the five-capability/requestId/usage/error boundary is requirement-derived. No vendor-specific contract type is proposed in domain objects.
- The legacy migration exception in H-B03 is not a requirement change; it is a proposed scoped, expiring, owner-assigned Human acceptance choice explicitly allowed by the pass criterion's “or Human-accepted exception”. It does not change D-14 and never means migration is complete.

## 6. Review verdict for this check

**R2 (including retained R1 changes) is consistent with accepted CANDIDATE-02 and HDR D-05/D-06/D-14/D-09; no accepted obligation is altered and no new blocking gate is added.** H-B01/H-B03 remain the only current Human design-review questions; H-B02/H-B04 are not Batch B blockers. One candidate pass criterion needs an H-B03 exception decision; R1 deliberately labels that dependency instead of claiming a false “all calls via interface”. All validations are NOT RUN. After ChatGPT review, Human decisions, and separate H-06 authorization, only then may Batch B execution begin.


## 7. R1 targeted-consistency notes

- **R1-01** (`04` §1.3, `05` V05-POC-01/10–12) clarifies the same accepted criterion (“queue may be lost, business state rebuilds”): only OPEN+PENDING gets a new delivery hint; SUCCEEDED/AWAITING_ACCEPTANCE is not re-executed; ACCEPTED is preserved; UNKNOWN is manual; FAILED requires an explicit policy-created new attempt. No requirement text is changed.
- **R1-02** narrows proof claims without narrowing any accepted pass/fail criterion: concurrency/lease/fencing/stale-worker/exactly-once stay for VAL-07/VAL-08; VAL-06 retains schema uniqueness within its original scope.
- **R1-03** removes candidate `EXPIRED` status from the recommendation; `deadlineAt` is only an attribute/guard. HDR D-05/D-06 do not require an EXPIRED enum; HDR D-08 lease expiry remains separate. This is proposed for H-B01, not approved.
- **R1-04** separates AcceptedTaskResult record immutability (candidate data rule) from business revocation/replacement (not decided; not in Batch B). D-06/D-09 remain unchanged.
- **R1-05** expands the H-B03 exception to a fully enumerated, dated, owner-assigned scope (10 direct modules incl. 2 scripts + specialized lipsync path); exception never means migration completed and never changes D-14.
- **R1-06** moves acceptance-role authority to VAL-09/D-09; VAL-06 fails only on field/type/reference constraints and uses synthetic actors.
- **Preconditions:** R1 adds no unapproved gate. The existing CANDIDATE-02 chain remains A-R completion/waiver + H-06 → B; VAL-05 design sign-off/waiver → VAL-06; VAL-14 parallel after H-06. ChatGPT review is a review step, not a formal gate.


## 8. R2 targeted-consistency notes (rejection → retry closure)

- **R2-01** (`03` §2.1/§6.3, `04` §1.2–1.3, `05` §1.2): adds a Task-owned append-only `CandidateRejection` record and a `rejectCurrentCandidate` transaction: original SUCCEEDED Attempt stays immutable; Task AWAITING_ACCEPTANCE → OPEN with the record; rejection alone creates no Attempt/Accepted; `Reconcile` returns `REJECTED_AWAITING_RETRY_DECISION` rather than re-entering acceptance. **No new TaskStatus / no new top-level aggregate.**
- **R2-02**: explicit separate `retryRejectedCandidate` requires prior rejection of the current SUCCEEDED attempt; atomically creates exactly one PENDING TaskAttempt with `attemptNo+1`, `retryOfAttemptId`, `createdBy`; Task stays OPEN; repeated request returns existing attempt; transaction failure leaves no new attempt/no retry state. New attempt success follows its own D-09 acceptance; old rejection is not reused.
- **R2-03**: R2 Reconcile matrix includes all required states: success awaiting first acceptance, rejected+no retry, rejected+retry, new PENDING, old SUCCEEDED with newer attempt, rejected then new success, plus invalid/repeated/transaction-failure handling. Only highest attemptNo is current.
- **R2-04**: adds V05-RJ-01..12; total proposed cases **64**, all **NOT RUN**. It does not add concurrency/lease/fencing/exactly-once proof (R1-02 boundary retained).
- **Human decisions:** no new or changed H-B item. H-B01/H-B03 remain; H-B02/H-B04 remain non-blocking/deferred. R2 rejection/retry is candidate design detail for the existing design review, not a new business rule accepted here.
- **HDR/D-09:** D-05 (business store truth), D-06 (three-object responsibilities), D-09 (Accepted only after QC + Human acceptance) unchanged; CandidateRejection is not an AcceptedTaskResult and never substitutes acceptance; acceptance authority still VAL-09/D-09. D-14 unaffected. No new gate; history statuses preserved.


## 9. R3 targeted-consistency notes (idempotent replay precedence)

- **R3-01/02** (`04` §1.2.1, `03` §6.4, `05` §1.3): operation-scoped keys are `('reject', taskId, attemptId)` and `('retry', taskId, retryOfAttemptId)`. Lookup of the durable result precedes `expectedRevision`, Task status and current-attempt guards. Matching fingerprint returns the original CandidateRejection/TaskAttempt without write; same-key changed semantic fields returns `IDEMPOTENCY_CONFLICT`; only when no result exists do expectedRevision/business preconditions apply, followed by a single transaction with write-time key recheck. `expectedRevision` is a precondition, not part of the replay fingerprint.
- This closes the R2 wording gap without changing R2's rejection record, explicit retry, attempt numbering, Reconcile matrix, immutability or concurrency boundary. **No new TaskStatus/field/aggregate; no new Human decision or gate; D-05/D-06/D-09/D-14 unchanged.**
- **R3-03**: adds V05-RJ-13..19; total proposed cases **71**, all **NOT RUN**. No concurrency/lease/fencing/exactly-once claim.
