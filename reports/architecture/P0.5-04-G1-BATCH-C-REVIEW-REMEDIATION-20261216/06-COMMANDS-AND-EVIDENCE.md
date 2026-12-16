# 06 — Commands and Evidence (remediation)

## Executed (fresh temp data; no network/real provider/key/business data)

```bash
DATA=$(mktemp -d /tmp/maicut-remediation-data-XXXXXX)
NODE_ENV=test MAICUT_DATA="$DATA" ./node_modules/.bin/vitest run \
  --config research/g1-batch-c/vitest.config.ts \
  --reporter=verbose --reporter=json --outputFile=/tmp/maicut_remediation_results.json
# exit 0; 5 test files; 152/152 passed; 0 failed; 0 skipped
./node_modules/.bin/tsc --noEmit -p research/g1-batch-c/tsconfig.json
# exit 0; no diagnostics
NODE_ENV=test BATCHB_NETWORK_DISABLED=1 MAICUT_DATA=$(mktemp -d /tmp/maicut-batchb-remediation-XXXXXX) \
  ./node_modules/.bin/vitest run --config research/g1-batch-b/vitest.config.ts --reporter=dot
# exit 0; 4 files; 71/71 passed
```

`152 = 148 baseline cases + 4 supplementary VAL-08 cases (V08-25..28)`. `candidate_assertion_result` PASS is not the formal R4 Gate status (67 PASS / 81 BLOCKED unchanged).

## Evidence files

- `evidence/vitest-results.json`, `evidence/vitest-verbose.log` — final 152 tests.
- `evidence/baseline-148-vitest-results.json` — original baseline result for comparison.
- `evidence/typecheck.txt`, `evidence/batchb-regression.log`, `evidence/commands.txt`, `evidence/run-metadata.json`.
- `evidence/diff-from-baseline.patch` — exact diff for lease.ts, val08.test.ts, gaps-decision-resumed.ts, README-DECISION-RESUMED.md.
- `evidence/gap-registry-check.json`, `evidence/baseline-verification.json`.
- Gate status: 67 PASS / 0 FAIL / 81 BLOCKED / 0 NOT RUN. VAL-08 PASS after remediation; VAL-07 PASS retained; VAL-09 53 BLOCKED; VAL-10 28 BLOCKED.
