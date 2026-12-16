# MAICUT P0.5-04 G1 — Batch C test-only harness (decision-resumed + review-remediation edition)

**Test-only, not production.** This directory was first created for the authorized Batch C execution run and is extended on the decision-resumed branch. The previous execution branch (head `a8333eb…`) preserves the original 32/43 VAL-07-only snapshot. With the four Human decisions accepted on 2026-12-16, this branch adds the remaining VAL-07/VAL-08 cases and candidate VAL-09/VAL-10 suites. **Gate status after H-C02 remediation: 67 PASS / 81 BLOCKED** (VAL-07 43 PASS, VAL-08 24 R4 cases PASS; VAL-09 and VAL-10 remain BLOCKED by open GAP reviews/sign-off). This remediation branch adds four supplementary VAL-08 cases V08-25..28 (28 VAL-08 tests total; 152 candidate assertions total). See `reports/architecture/P0.5-04-G1-BATCH-C-REVIEW-REMEDIATION-20261216/`.

## Layout

- `tests/val07.test.ts` — 32 Vitest case tests (`V07-01` title prefix); all passed in the final run.
- `tests/val07-hc01.test.ts` — the 11 H-C01-dependent cases now accepted.
- `tests/val08.test.ts` — 24 original H-C02/lease/fencing cases + 4 remediation cases V08-25..28 (28 total; original assertions unchanged).
- `tests/val09.test.ts` — 53 candidate AcceptanceDecision cases (candidate assertions green; gate status BLOCKED).
- `tests/val10.test.ts` + `val10-helpers.ts` — 28 candidate Batch/Item cases (candidate assertions green; gate BLOCKED).
- `tests/val07-helpers.ts` — deterministic fixtures/reload helpers.
- `src/outbox.ts` — in-memory atomic outbox reference model + fault-injection hooks.
- `src/evidence.ts` — test-only AttemptCallEvidence schema, append-only store, query/coverage.
- `src/fake-provider.ts` — deterministic in-memory call/lookup stub (no network).
- `src/batch-b-model.ts`, `src/batch-b-store.ts` — local copies of accepted Batch B test-only model/store for fixtures (source: research/g1-batch-b; only import path edits).
- `src/hc01.ts` — accepted H-C01 four-quadrant capability matrix representation.
- `src/lease.ts`, `src/retry.ts` — test-only lease/fencing reference model (now includes resource-level max-token validation at the simulated authoritative write boundary) and retry model for VAL-08.
- `src/acceptance.ts` — candidate AcceptanceDecision/auth/ownership/idempotency model for VAL-09.
- `src/batch10.ts` — candidate Batch container/Item summary model for VAL-10.
- `src/gaps-decision-resumed.ts` — active explicit OPEN record for GAP-07-02 / GAP-09-01..05 / GAP-10-01 (7 gaps). `src/gaps.ts` is the older single-gap file retained for history and is not the active registry.

## Run

```bash
DATA=$(mktemp -d /tmp/maicut-batchc-data-XXXXXX)
NODE_ENV=test MAICUT_DATA="$DATA" ./node_modules/.bin/vitest run \
  --config research/g1-batch-c/vitest.config.ts --reporter=verbose --reporter=json --outputFile=/tmp/maicut_batchc_val07_results.json
./node_modules/.bin/tsc --noEmit -p research/g1-batch-c/tsconfig.json
```

Results/evidence (decision-resumed): `reports/architecture/P0.5-04-G1-BATCH-C-DECISION-AND-RESUMED-VALIDATION-20261216/`.
Review-remediation evidence: `reports/architecture/P0.5-04-G1-BATCH-C-REVIEW-REMEDIATION-20261216/`.
Historical first execution: `reports/architecture/P0.5-04-G1-BATCH-C-VALIDATION-20261216/`.

**No production code/schema/config/dependency was changed.** All test data is synthetic and temp-only. Gate status after the accepted decisions: VAL-07 PASS, VAL-08 PASS, VAL-09 BLOCKED (open GAP-09-01/02/03 review + result sign-off), VAL-10 BLOCKED (predecessor and GAP-10-01). Candidate assertions 152/152 green (148 baseline + 4 remediation) are evidence only, not a PASS claim for the blocked VALs. VAL-08 Gate PASS is decided by R4 criteria after remediation, not by the count alone.
