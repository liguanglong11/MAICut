# 01 — Batch B ChatGPT Review Remediation Report — atomic retry/acceptance commit (2026-12-16)

**STATUS: REVIEW REMEDIATION EXECUTED — 71/71 TESTS PASS — AWAITING CHATGPT RE-REVIEW.**
This is a remediation of the already H-06-authorized Batch B (VAL-05/06/14), not a new validation scope or an acceptance of Batch B final results. **No next batch, production implementation or implementation authorization follows from this report.**

| Item | Value |
|---|---|
| Prior Batch B archive (preserved) | `reports/architecture/P0.5-04-G1-BATCH-B-VALIDATION-20261216/` at main `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026` |
| Remediation archive (new) | `reports/architecture/P0.5-04-G1-BATCH-B-REVIEW-REMEDIATION-20261216/` |
| Authority | Existing Human H-06 Batch B authorization (VAL-05/06/14 only), restated in the prior archive `01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md`; no new Human decision requested or implied |
| Scope | Fix the two atomicity defects found by ChatGPT review; add the specified fault-injection assertions; rerun the existing 71 cases and tsc |
| Result | **71/71 PASS; 0 failed/skipped; tsc exit 0**; no R3 test criteria changed |

## 1. Original defect and root cause

Both operations had a **write-then-validate** shape. The first map write happened before a later `bumpTask` call which itself called `ProductionTaskSchema.parse(...)` and could throw.

### 1.1 `retryRejectedCandidate` — orphan new Attempt

**Before (retained under [evidence/pre-fix/src/store.ts](evidence/pre-fix/src/store.ts)):**

```text
... checks ...
const parsed = TaskAttemptSchema.parse(newAttempt);
this.attempts.set(parsed.attemptId, parsed);   // WRITE #1
this.bumpTask(taskAfterHook, {});               // parse + tasks.set; CAN THROW AFTER #1
return { attempt: clone(parsed), created: true };
```

Root cause: `bumpTask` performed a second validation/transformation (`ProductionTaskSchema.parse` including updated `revision`/`updatedAt`) *after* the first map write. If `bumpTask` threw (for example from an invalid generated timestamp or schema validation), the store could contain: one new PENDING attempt, Task revision unchanged, old rejection unchanged — an orphan attempt. The error path did not undo write #1.

### 1.2 `appendAcceptedResult` — Accepted record without Task ACCEPTED

**Before:**

```text
result = AcceptedTaskResultSchema.parse(input);
... ref/QC/current-attempt checks ...
this.accepted.set(result.resultId, clone(result));   // WRITE #1
this.bumpTask(task, { status:'ACCEPTED', acceptedResultId: result.resultId });  // CAN THROW
return { result: clone(result), created: true };
```

Root cause: an AcceptedTaskResult could be stored while the Task remained `AWAITING_ACCEPTANCE` (or with an un-updated revision) if the second `bumpTask` parse/write failed. The two-record pair was not all-or-nothing.

## 2. Fix — build and validate everything before an explicit commit

The changed implementation is [evidence/test-only-workspace/src/store.ts](evidence/test-only-workspace/src/store.ts) (605 lines). Old/new code and line deltas are in [remediation.diff](evidence/remediation.diff).

### 2.1 New preparation/commit boundary

- `PreparedCommit` carries the fully built `task` plus optional new `attempt` or `accepted` result.
- **`beforeCommit(prepared)`** is called only after **all** fields and both result objects have been constructed and passed their Zod schema validations. It has no business-validation work after it.
- `commitPreparedPair(operation, prepared, firstWrite, secondWrite)` snapshots the `tasks`, `attempts` and `accepted` maps, applies only the two prepared writes, optionally invokes the test-only `afterFirstCommitWrite` fault hook after the first write, then applies the second write. On any exception it restores all three maps and rethrows.
- `afterFirstCommitWrite` is an additional proof point: the first write is observably present inside the hook, then the injected exception must leave no trace after rollback. Thus the evidence is not merely “throw before the first write”.
- `afterInitialChecks` is preserved for existing V05-RJ-19 interleaving tests (idempotency recheck before write). It is not used as the new atomicity proof.

### 2.2 `retryRejectedCandidate` — commit order after fix

1. Keep R3 precedence exactly: operation-scoped retry idempotency lookup → matching result returns / conflict throws — before `expectedRevision`, current-attempt and state guards.
2. Keep the existing after-initial-check rechecks (revision/status/rejection/current attempt) and all original constraints.
3. Construct and schema-validate the new `TaskAttempt` (`attemptNo = max+1`, `PENDING`, `retryOfAttemptId`, `createdBy`).
4. Construct and schema-validate the updated `ProductionTask` (same OPEN status, rejection retained, `revision+1`, updatedAt).
5. Call `beforeCommit(prepared)` (fault/hook point; everything that could fail in preparation is already past).
6. `commitPreparedPair`: write new Attempt, then write updated Task; snapshot/restore around both writes. **No `bumpTask` call remains after the first write.**
7. Only after successful commit, return cloned new attempt.

### 2.3 `appendAcceptedResult` — commit order after fix

1. Validate the complete `AcceptedTaskResult` (including hash equality), existing resultId idempotency path, and all original D-09 preconditions: task exists, no duplicate accepted for task/attempt, attempt exists, same task, SUCCEEDED, Task `AWAITING_ACCEPTANCE`, current attempt, no rejection. No precondition is removed or weakened.
2. Construct and schema-validate the updated `ProductionTask` with `status: ACCEPTED`, `acceptedResultId: result.resultId`, `revision+1`, updatedAt.
3. Call `beforeCommit(prepared)`.
4. `commitPreparedPair`: insert AcceptedTaskResult, then update Task; snapshot/restore around both writes. **No `bumpTask` call remains after the first write.**
5. Only after successful commit, return the result.

These are in-memory test-only operations. The helper emulates all-or-nothing behavior for the synthetic store; it does not claim a database transaction implementation or concurrency proof.

## 3. Fault-injection verification (existing cases extended; count stays 71)

Both required cases remain the same V05-RJ-07 / V06-17 IDs (no new case IDs, no changed R3 acceptance criterion). Tests: [val05.test.ts](evidence/test-only-workspace/tests/val05.test.ts), [val06.test.ts](evidence/test-only-workspace/tests/val06.test.ts).

### V05-RJ-07 — retry atomicity

Input state: Task OPEN with one CandidateRejection for SUCCEEDED attempt S; old revision recorded. The test now does all of the following:

| Injection point | What the test asserts |
|---|---|
| Earlier `afterInitialChecks` throw (retained) | exception propagates; snapshot unchanged (kept as an early guard-path check, not the proof) |
| `beforeCommit` throw after all preparation | prepared object has `retryRejectedCandidate`; new attempt `attemptNo=2`, `PENDING`, `retryOfAttemptId=S`, schema-valid; updated Task is `OPEN`, revision+1, exactly 1 rejection, schema-valid; snapshot observed inside hook equals pre-fault snapshot (no write yet); after throw: Attempt count 1, Task status/revision unchanged, rejection retained, Accepted absent; `Reconcile` = `REJECTED_AWAITING_RETRY_DECISION` |
| `afterFirstCommitWrite` throw | inside hook: Attempt count already 2 (first write visible), Task revision is still old (second write not done); after throw: full snapshot equal to pre-fault; attempts back to 1; Task status/revision/rejection unchanged; Reconcile still rejected |
| Later retry with same state | succeeds: new attemptNo=2 PENDING, Attempt count 2, Task revision+1, no Accepted |

### V06-17 — Acceptance atomicity

Input state: Task `AWAITING_ACCEPTANCE` with current SUCCEEDED attempt; `before` snapshot recorded.

| Scenario | Assertion |
|---|---|
| Original illegal direct `transitionTask(...ACCEPTED)` | rejected with `ACCEPTANCE_REQUIRES_TRANSACTION`; snapshot unchanged (original assertion retained) |
| `beforeCommit` throw after all preparation | prepared `appendAcceptedResult` contains Accepted input and updated Task with `status=ACCEPTED`, `acceptedResultId=resultId`, `revision=old+1`; both are schema-valid; inside-hook snapshot equals before; after throw: AcceptedTaskResult absent, Task still `AWAITING_ACCEPTANCE`, revision unchanged |
| `afterFirstCommitWrite` throw | inside hook: AcceptedTaskResult is already visible with the resultId, but Task is still `AWAITING_ACCEPTANCE` at old revision; after throw: snapshot equals before; accepted absent, Task still awaiting |
| Later legal acceptance | succeeds: Task `ACCEPTED`, `acceptedResultId` set, Accepted record equals result; existing cancellation/immutability checks still pass |

The `afterFirstCommitWrite` rows specifically prove that a failure **after the first real write** is rolled back; the `beforeCommit` rows prove that when the failure is injected all result-construction/schema-validation is already complete.

## 4. Full regression result and TypeScript check

- Command (new temp `MAICUT_DATA`, no credentials/network): `NODE_ENV=test BATCHB_NETWORK_DISABLED=1 MAICUT_DATA=<temp> ./node_modules/.bin/vitest run --config research/g1-batch-b/vitest.config.ts --reporter=verbose --reporter=json --outputFile=/tmp/maicut_remediation_full_results.json`
- **71 tests / 71 passed / 0 failed / 0 pending / 0 todo; 4 test files passed; `success=true`**.
- Group counts unchanged: VAL-05 DOC 5/5, VAL-05 POC/RJ 31/31, VAL-06 19/19, VAL-14 16/16.
- New run start `2026-12-16 17:05:47.970 +08:00`; Vitest duration 1.33 s. (The same 71 case IDs as the prior archive are present; no case added/removed.)
- TypeScript: `./node_modules/.bin/tsc --noEmit -p research/g1-batch-b/tsconfig.json` — **exit 0, no diagnostics**.
- Raw new run: [vitest-full-results.json](evidence/vitest-full-results.json), [vitest-full-run.log](evidence/vitest-full-run.log), [validation-summary.json](evidence/validation-summary.json), [environment.json](evidence/environment.json).
- Prior failed-iteration logs were not overwritten/deleted; they remain in the previous archive at `...BATCH-B-VALIDATION-20261216/evidence/development-iterations/` (prior archive manifest still verifies 39/39 files). No new failure iteration occurred in the remediation canonical run.

## 5. Files changed and proof production was untouched

Compared with the prior archived `evidence/test-only-workspace` snapshot, **only these 3 files differ**; all other test-only files (including `README.md`, design docs, model, provider contract/fake, val05-doc and val14 tests, tsconfig, vitest config) are byte-identical:

| File (test-only) | Prior SHA-256 | Remediation SHA-256 | Lines old → new | + / − |
|---|---|---|---|---:|
| `research/g1-batch-b/src/store.ts` | `03b00496e4133396f8b16ea49e93fed56c1858dd4125af95be3cdf3f0e7bf058` | `2868064aa1a7e5a6c925f14059d698022a6ba6df06a4f83a16b6ff5eab26ce1c` | 545 → 605 | +69 / −9 |
| `research/g1-batch-b/tests/val05.test.ts` | `f92f09338b7f90826e86c89b9fd121a5f081c87eb4791a08b8c745cbad3dd0b6` | `6672a4e6a9760aeb65a215881ad37b06a89608b853dd643c43fff37a10aef173` | 597 → 646 | +53 / −4 |
| `research/g1-batch-b/tests/val06.test.ts` | `043b240f003047e7a2e43fe3fb9f434aa84656612d22483c0a4848da4594d78a` | `f00a0025d4f96097dd8924e8947f6cfe9e22d604588ca3a8b208e0354b49155f` | 415 → 460 | +46 / −1 |

- Full per-file mapping (all 15 test-only snapshot files + run artifacts): [old-new-hashes.csv](evidence/old-new-hashes.csv).
- Production files: no tracked diff (`git diff --stat` empty); `git status --short` only `?? reports/` and `?? research/`; package.json/pnpm-lock/remotion package hashes remain prior values. No production code, DB/schema, dependency, config, environment, credentials or real Provider was changed or called.
- Prior archive files and R3/HDR/decision-register/CANDIDATE-02/historical results were not modified; prior archive verifier still reports 39/39 files intact.

## 6. Old ↔ new evidence correspondence

| New evidence | Corresponding old evidence / meaning |
|---|---|
| [pre-fix/src/store.ts](evidence/pre-fix/src/store.ts), [pre-fix/tests/val05.test.ts](evidence/pre-fix/tests/val05.test.ts), [pre-fix/tests/val06.test.ts](evidence/pre-fix/tests/val06.test.ts) | byte-for-byte copies of the prior archive test-only snapshot files that had the defect; prior snapshot at old main `9d3846c5…` |
| [remediation.diff](evidence/remediation.diff) | unified diff old→new for exactly those 3 files |
| [old-new-hashes.csv](evidence/old-new-hashes.csv) | old/new SHA-256 for snapshot files and key run artifacts (changed/unchanged) |
| [vitest-full-results.json](evidence/vitest-full-results.json), [vitest-full-run.log](evidence/vitest-full-run.log), [validation-summary.json](evidence/validation-summary.json) | prior run had 71/71, same case IDs; new run after remediation also has 71/71, same 71 IDs, with strengthened RJ-07/V06-17 assertions |
| [environment.json](evidence/environment.json), [typecheck.log](evidence/typecheck.log), [typecheck.exit](evidence/typecheck.exit) | new run date 2026-12-16 17:05:47 +08, temp data path, same Node v20.19.5, tsc exit 0 |
| prior archive `/evidence/development-iterations/` (unchanged) | all earlier failed-iteration logs retained; not rewritten |

**Required distinction:** the previous 71/71 PASS ran the pre-remediation assertions; this remediation's 71/71 PASS reruns the same cases with strengthened RJ-07/V06-17 atomicity assertions on the fixed implementation. No original test criterion was weakened, no test was silently skipped, and nothing here declares final Human acceptance.

## 7. Boundaries

- This is coverage of the two review defects (and fault-injection evidence); it does not add new VALs, new criteria, or new acceptance decisions.
- No real Provider/API key, no production data, no dependency/config/environment change, no Batch C–F or P0.5-05.
- **Await ChatGPT re-review of this remediation. Stop here; do not start another batch.**
