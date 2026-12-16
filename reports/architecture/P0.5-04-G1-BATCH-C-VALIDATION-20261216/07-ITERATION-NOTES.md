# 07 — Iteration / Failure Notes (development only)

This is a minimal record of test-harness defects caught before the final run. They are **not** Batch C case FAIL results.

1. First `tsc --noEmit -p research/g1-batch-c/tsconfig.json` returned 2 errors: `beginAttempt(rt, {beforeCommit...})` matched the helper's `taskId` parameter rather than hooks (TS2345). This was a test-helper signature defect, not a R4 requirement failure.
2. First Vitest run: 31 passed / 2 failed:
   - V07-16 threw `task [object Object] not found` for the same helper-signature defect;
   - V07-17 expected one relay entry on iteration 2 but had claimed on iteration 1, so no pending row remained — a test sequencing error.
   Fixed by changing helper signature to `(rt, hooks={}, taskId='task-1')`, corrected V07-17 to relay three times before claiming, and strengthened V07-33 to actually assert the mismatched lookup rejection. Then `tsc` exit 0 and **32/32 PASS**. No assertion/criterion was removed or weakened.
3. Batch B regression first invocation: 70/71 because command omitted `BATCHB_NETWORK_DISABLED=1`; V05-POC-09 expected that env variable. Reran with the accepted command env: 71/71 pass. This was a command/environment omission, not a code regression.
4. Evidence: `evidence/val07-first-run-development-failure.log`; `evidence/batchb-regression-first-attempt.log`; corrected logs in `evidence/`.
