# MAICUT P0.5-04 G1 — Batch C VAL-07 test-only harness (partial execution)

**Test-only, not production.** This directory was created for the authorized Batch C execution run (H-06 from the Human message). It contains only the executable VAL-07 H-C01-independent subset (32/43); all other Batch C cases were blocked before execution.

## Layout

- `tests/val07.test.ts` — 32 Vitest case tests (`V07-01` title prefix); all passed in the final run.
- `tests/val07-helpers.ts` — deterministic fixtures/reload helpers.
- `src/outbox.ts` — in-memory atomic outbox reference model + fault-injection hooks.
- `src/evidence.ts` — test-only AttemptCallEvidence schema, append-only store, query/coverage.
- `src/fake-provider.ts` — deterministic in-memory call/lookup stub (no network).
- `src/batch-b-model.ts`, `src/batch-b-store.ts` — local copies of accepted Batch B test-only model/store for fixtures (source: research/g1-batch-b; only import path edits).
- `src/gaps.ts` — explicit GAP-07-02 OPEN notice.

## Run

```bash
DATA=$(mktemp -d /tmp/maicut-batchc-data-XXXXXX)
NODE_ENV=test MAICUT_DATA="$DATA" ./node_modules/.bin/vitest run \
  --config research/g1-batch-c/vitest.config.ts --reporter=verbose --reporter=json --outputFile=/tmp/maicut_batchc_val07_results.json
./node_modules/.bin/tsc --noEmit -p research/g1-batch-c/tsconfig.json
```

Results/evidence: `reports/architecture/P0.5-04-G1-BATCH-C-VALIDATION-20261216/`.

**No production code/schema/config/dependency was changed.** All test data is synthetic and temp-only. VAL-07 overall remains BLOCKED due H-C01; VAL-08/09/10 blocked by predecessor/H-B04 gates.
