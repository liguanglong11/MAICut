# MAICUT P0.5-04 G1 — Batch B test-only validation workspace

**Status: Batch B validation executed under H-06; 71/71 cases PASS at 2026-12-16.**
This directory is **test-only research code**. It is not production code, not imported by `src/`, and is not an approved production schema or Provider implementation. No dependency, root config, database, queue, network or credential was added or used.

## Layout

- `src/model.ts` — R3 candidate ProductionTask/TaskAttempt/AcceptedTaskResult Zod schemas and pure transition tables.
- `src/store.ts` — in-memory VAL-05/VAL-06 reference business store: attempt allocation, guarded transitions, rejection/retry with R3 idempotency, atomic Accepted append, pure `reconcile()`.
- `src/provider/contract.ts` — VAL-14 five-capability Provider contract, pre-invocation validation, explicit ProviderDirectory.
- `src/provider/fake-provider.ts` — scripted no-network FakeProvider and call audit log.
- `tests/val05.test.ts` — V05-POC-01..12 and V05-RJ-01..19.
- `tests/val05-doc.test.ts` — V05-DOC-01..05 design-content checks.
- `tests/val06.test.ts` — V06-01..19 schema/state/repository tests.
- `tests/val14.test.ts` — V14-01..16 contract/fake/static-audit tests.
- `tests/helpers.ts` — synthetic fixtures only.
- `design/` — VAL-05 design contract and VAL-14 contract review/static audit.
- `vitest.config.ts` / `tsconfig.json` — isolated test-only configs (root package.json/vitest.config.ts untouched).

## Run (from repository root)

```bash
DATA=$(mktemp -d /tmp/maicut-batchb-data-XXXXXX)
NODE_ENV=test BATCHB_NETWORK_DISABLED=1 MAICUT_DATA="$DATA" \
  ./node_modules/.bin/vitest run --config research/g1-batch-b/vitest.config.ts \
  --reporter=verbose --reporter=json --outputFile=/tmp/maicut_batchb_full_results.json

./node_modules/.bin/tsc --noEmit -p research/g1-batch-b/tsconfig.json
```

- Node v20.19.5; Vitest 2.1.9; TypeScript 5.9.3; Zod 3.25.76; no new dependency.
- `MAICUT_DATA` is always a fresh temp directory for the validation run; `NODE_ENV=test`; no credential env is read by this code.
- Do **not** run production server or real Provider from this workspace. All provider interactions are `ScriptedFakeProvider` data.

## Final result

71 proposed cases: VAL-05 36 = DOC 5 + POC 12 + RJ 19; VAL-06 19; VAL-14 16. All 71 PASS in the final run (0 failed, 0 skipped). Intermediate test-harness assertion/typing errors are retained in the validation archive's `evidence/development-iterations/`; they were corrected without weakening any R3 criterion and rerun. See `reports/architecture/P0.5-04-G1-BATCH-B-VALIDATION-20261216/` for reports, receipts, hashes and review status.
