# MAICUT P0.5-04 G1 — Batch C test-only harness (decision-resumed edition)

**Test-only, not production.** This directory was first created for the authorized Batch C execution run and is extended on the decision-resumed branch. The previous execution branch (head `a8333eb…`) preserves the original 32/43 VAL-07-only snapshot. With the four Human decisions accepted on 2026-12-16, this branch adds the remaining VAL-07/VAL-08 cases and candidate VAL-09/VAL-10 suites. **Gate status: 67 PASS / 81 BLOCKED** (VAL-07 43 PASS, VAL-08 24 PASS; VAL-09 and VAL-10 remain BLOCKED by open GAP reviews/sign-off). See `reports/architecture/P0.5-04-G1-BATCH-C-DECISION-AND-RESUMED-VALIDATION-20261216/`.

## Layout

- `tests/val07.test.ts` — 32 Vitest case tests (`V07-01` title prefix); all passed in the final run.
- `tests/val07-hc01.test.ts` — the 11 H-C01-dependent cases now accepted.
- `tests/val08.test.ts` — 24 H-C02/lease/fencing cases.
- `tests/val09.test.ts` — 53 candidate AcceptanceDecision cases (candidate assertions green; gate status BLOCKED).
- `tests/val10.test.ts` + `val10-helpers.ts` — 28 candidate Batch/Item cases (candidate assertions green; gate BLOCKED).
- `tests/val07-helpers.ts` — deterministic fixtures/reload helpers.
- `src/outbox.ts` — in-memory atomic outbox reference model + fault-injection hooks.
- `src/evidence.ts` — test-only AttemptCallEvidence schema, append-only store, query/coverage.
- `src/fake-provider.ts` — deterministic in-memory call/lookup stub (no network).
- `src/batch-b-model.ts`, `src/batch-b-store.ts` — local copies of accepted Batch B test-only model/store for fixtures (source: research/g1-batch-b; only import path edits).
- `src/hc01.ts` — accepted H-C01 four-quadrant capability matrix representation.
- `src/lease.ts`, `src/retry.ts` — lease/fencing and retry reference models for VAL-08.
- `src/acceptance.ts` — candidate AcceptanceDecision/auth/ownership/idempotency model for VAL-09.
- `src/batch10.ts` — candidate Batch container/Item summary model for VAL-10.
- `src/gaps.ts` — explicit OPEN record for GAP-07-02/09-01..05/10-01.

## Run

```bash
DATA=$(mktemp -d /tmp/maicut-batchc-data-XXXXXX)
NODE_ENV=test MAICUT_DATA="$DATA" ./node_modules/.bin/vitest run \
  --config research/g1-batch-c/vitest.config.ts --reporter=verbose --reporter=json --outputFile=/tmp/maicut_batchc_val07_results.json
./node_modules/.bin/tsc --noEmit -p research/g1-batch-c/tsconfig.json
```

Results/evidence (decision-resumed): `reports/architecture/P0.5-04-G1-BATCH-C-DECISION-AND-RESUMED-VALIDATION-20261216/`.
Historical first execution: `reports/architecture/P0.5-04-G1-BATCH-C-VALIDATION-20261216/`.

**No production code/schema/config/dependency was changed.** All test data is synthetic and temp-only. Gate status after the accepted decisions: VAL-07 PASS, VAL-08 PASS, VAL-09 BLOCKED (open GAP-09-01/02/03 review + result sign-off), VAL-10 BLOCKED (predecessor and GAP-10-01). Candidate assertions 148/148 green are evidence only, not a PASS claim for the blocked VALs.
