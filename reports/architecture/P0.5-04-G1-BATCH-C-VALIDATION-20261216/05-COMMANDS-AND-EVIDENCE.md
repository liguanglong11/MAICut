# 05 — Commands, Test Files, Toolchain and Evidence

**Execution scope:** VAL-07 H-C01-independent subset (32 cases) only. 116 cases BLOCKED by gate; no VAL-08/09/10 test was run.

## 1. Toolchain / environment (no dependency change)

Node **v20.19.5**; Vitest **2.1.9**; TypeScript **5.9.3**; Zod **3.25.76**; existing root `node_modules` only. New code is in `research/g1-batch-c/`; no new package, no config/env/service change.

## 2. Actual commands

```bash
# official VAL-07 executable-subset run (fresh temp data)
DATA=$(mktemp -d /tmp/maicut-batchc-data-final-XXXXXX)
NODE_ENV=test MAICUT_DATA="$DATA" ./node_modules/.bin/vitest run \
  --config research/g1-batch-c/vitest.config.ts --reporter=verbose \
  --reporter=json --outputFile=/tmp/maicut_batchc_val07_results.json
# exit 0; 1 test file; 32 tests passed, 0 failed, 0 skipped

./node_modules/.bin/tsc --noEmit -p research/g1-batch-c/tsconfig.json
# exit 0; no diagnostics

# Batch B accepted-test regression, correct env
NODE_ENV=test BATCHB_NETWORK_DISABLED=1 MAICUT_DATA=$(mktemp -d /tmp/maicut-batchb-regression-XXXXXX) \
  ./node_modules/.bin/vitest run --config research/g1-batch-b/vitest.config.ts --reporter=dot
# exit 0; 4 files; 71/71 passed
```

No network, real Provider, API key, production data or production code/schema/DB/migration was used. Each run used a fresh temporary `MAICUT_DATA` directory.

## 3. Test source and evidence map

- `research/g1-batch-c/tests/val07.test.ts` — 32 case tests (each into title `V07-NN`), all passed.
- `research/g1-batch-c/tests/val07-helpers.ts` — fixtures, state transitions, disk persist/reload.
- `research/g1-batch-c/src/outbox.ts` — test-only atomic outbox/outbox hooks (fault injection + restore).
- `research/g1-batch-c/src/evidence.ts` — test-only AttemptCallEvidence schema/store/query/coverage.
- `research/g1-batch-c/src/fake-provider.ts` — deterministic in-memory call/lookup counter, no I/O.
- `research/g1-batch-c/src/batch-b-model.ts`, `batch-b-store.ts` — copied test-only Batch B model/store used only as local fixtures (same accepted model; no production import).
- `research/g1-batch-c/src/gaps.ts` — declared GAP-07-02 OPEN.
- `evidence/vitest-results.json` — machine JSON for 32 tests.
- `evidence/vitest-verbose.log` — verbose names/statuses.
- `evidence/typecheck.txt` — typecheck command + exit 0; `typecheck-empty.txt` empty output.
- `evidence/run-metadata.json` — versions, git refs, command context; `evidence/baseline-verification.json` — baseline/manifest validation.
- `evidence/batchb-regression-rerun.log` — 71/71 regression pass.

## 4. Assertion traceability

All 148 cases each have `required_assertion`, `forbidden_or_no_write`, `evidence_requirement`, `actual_result`, `failure_or_block_reason` and `evidence_location` in `01-CASE-RESULTS.csv`. For the 32 PASS cases, `evidence_location` includes the exact `research/g1-batch-c/tests/val07.test.ts:<line>` test line and the JSON test title; `actual_result` records Vitest assertion status. No PASS is based on static review, plan existence or inference.

The 116 BLOCKED cases were **not executed**, so `actual_result` says BLOCKED and `failure_or_block_reason` states gate; they are not marked FAIL/PASS.

## 5. Development-iteration failure record (not R4 case failure)

The first harness run had 2 failing tests due to test-code defects: `beginAttempt(rt, hooks)` signature was interpreted as a taskId (TS2345; then runtime `task [object Object] not found`) and V07-17 claimed its outbox on the first loop iteration so later relays saw zero pending. Fixed test helper signature/ordering and reran: **32/32 pass**, tsc exit 0. No R4 criterion/assertion was deleted or lowered; V07-33 mismatch-rejection assertion was strengthened during correction. Log: `evidence/val07-first-run-development-failure.log`.

Batch B regression first command omitted the test-required `BATCHB_NETWORK_DISABLED=1`, causing V05-POC-09 expected undefined vs `1`; rerun with correct env gave 71/71. Logs preserved in evidence; this is not a code regression and was not counted as a Batch C result.
