# 07 — Iteration Notes

- The review-identified P1 deficiency is a missing **resource max-token check** in the test-only `LeaseFence.validateWrite`; the baseline 24 VAL-08 tests had no assertion that could detect it because they only used same-attempt takeover or expired leases. V08-25 is the direct regression test for that path.
- The fix adds a new rejection reason `STALE_RESOURCE_TOKEN` and a new simulated authoritative method `authorizeWrite`; it does not remove or weaken any existing assertion or alter H-C02 semantics.
- No final test failures. All 152 candidate assertions passed after the fix; original baseline 148 remain passing.
- P2 had a data/registry omission, not a test failure: `GAP-09-01` had been absent from the active gap map. Restored from R4 §3; all 7 gaps remain OPEN. README pointer corrected.
