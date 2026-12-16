# 07 — VAL-10: 28 Candidate Assertions GREEN, Gate Status BLOCKED (not PASS)

The `research/g1-batch-c/tests/val10.test.ts` candidate suite ran and all **28/28 assertions passed**. It covers the test-only Batch container, 1:1 Batch Item→ProductionTask/ItemAttempt→TaskAttempt mapping, `executionState` vs derived acceptance, valid AcceptedTaskResult links, deterministic BatchSummary, dependencies, recovery and GAP-10-01 boundaries.

**This is not a VAL-10 PASS.** R4 requires VAL-08 PASS **and VAL-09 PASS** before VAL-10; VAL-09 remains BLOCKED. GAP-10-01 (Batch/Item test mapping) is OPEN design review. All 28 rows therefore have primary status **BLOCKED** with `candidate_assertion_result=PASS` (evidence only).

No production Batch/Item schema or D-06/D-10 claim is made; no silent Item=ProductionTask assumption. GAP-10-01 and GAP-09-05 remain OPEN.
