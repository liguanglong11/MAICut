# 08 — Commands, Toolchain and Evidence (decision-resumed run)

## Toolchain / scope

Node **v20.19.5**; Vitest **2.1.9**; TypeScript **5.9.3**; Zod **3.25.76**; existing dependencies only. Fresh temp `MAICUT_DATA` each run. No network/real Provider/key/business data; test-only synthetic fixtures; no production code/schema/DB/config/dependency/environment change.

## Actual final commands

```bash
DATA=$(mktemp -d /tmp/maicut-batchc-resumed-data-final-XXXXXX)
NODE_ENV=test MAICUT_DATA="$DATA" ./node_modules/.bin/vitest run \
  --config research/g1-batch-c/vitest.config.ts --reporter=verbose \
  --reporter=json --outputFile=/tmp/maicut_batchc_resumed_results.json
# exit 0; 5 files; 148 tests passed; 0 failed/skipped
./node_modules/.bin/tsc --noEmit -p research/g1-batch-c/tsconfig.json
# exit 0; empty output

NODE_ENV=test BATCHB_NETWORK_DISABLED=1 MAICUT_DATA=$(mktemp -d /tmp/maicut-batchb-resumed-regression-XXXXXX) \
  ./node_modules/.bin/vitest run --config research/g1-batch-b/vitest.config.ts --reporter=dot
# exit 0; 4 files; 71/71 passed
```

**Important:** the 148/148 candidate assertion pass is evidence; primary gate statuses are **67 PASS / 81 BLOCKED** (see 03). We do not upgrade the 53+28 blocked cases to PASS.

## Evidence files

- `evidence/vitest-results.json` — machine JSON: 148 total/148 passed/5 files/0 failed.
- `evidence/vitest-verbose.log` — actual verbose result output.
- `evidence/prior-32-pass-vitest-results.json` — original 32-case PASS evidence from the previous execution (retained; old execution branch untouched).
- `evidence/typecheck.txt` — command + exit 0 + no diagnostics.
- `evidence/batchb-regression.log` — Batch B accepted regression 71/71.
- `evidence/commands.txt`; `evidence/run-metadata.json`.
- `evidence/val07-hc01-success.log`, `evidence/iteration-val08-first-run.log`, `evidence/iteration-val09-first-run.log`, `evidence/iteration-val10-first-run.log` — development iteration logs (see 09; not final results).

## Test-only additions (on this branch only)

`src/hc01.ts` (accepted capability matrix representation), `src/lease.ts`, `src/retry.ts`, `src/acceptance.ts`, `src/batch10.ts`; `tests/val07-hc01.test.ts`, `val08.test.ts`, `val09.test.ts`, `val10.test.ts`, `val10-helpers.ts`; updated `src/gaps.ts` with all still-open gaps and README; the original `tests/val07.test.ts` 32 cases were not changed.
