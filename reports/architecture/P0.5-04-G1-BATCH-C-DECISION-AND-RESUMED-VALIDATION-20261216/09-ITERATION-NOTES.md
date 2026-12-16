# 09 — Iteration Notes (development only; not final FAIL statuses)

During development these defects were fixed before the final 148/148 candidate run. No R4 criterion was deleted, lowered or rewritten; the final gate status is unaffected (67 PASS / 81 BLOCKED).

1. `val07-hc01.test.ts` had a stray TS field access; removed the line, tsc back to 0.
2. VAL-08 V08-21 expected exact `WRONG_TOKEN`, got `WRONG_OWNER`; both are valid rejection reasons by the required checks. Test now asserts the owner-mismatch and token-mismatch paths separately, still requires rejection and no state change.
3. VAL-09 V09-08 expected conflict after an opposite-decision attempt by another principal; after R4 ownership-before-fingerprint the correct generic result is ACCESS_DENIED. Test now asserts not accepted + ACCESS_DENIED (R4's required no-leak).
4. VAL-09 V09-25 authenticated ACCEPT_HUMAN but decidedBy was REJECT_HUMAN (auth mismatch instead of authorization denial); test fixed self-consistency.
5. VAL-09 V09-15 needed a discriminated-union narrowing check; added.
6. VAL-09 V09-24 wrongly expected AUTH_REJECTED for a missing-task request (correct: authenticated allowed → INVALID guard).
7. **GAP-09-04 boundary:** an earlier draft asserted that a revoked former Human could replay their old idempotent request. That would decide an explicitly unresolved GAP; removed. Test now only asserts a new decision action after revocation is AUTHORIZATION_DENIED, and previous immutable records unchanged.
8. VAL-10 V10-05 compared an array snapshot to an object; fixed to compare the old attempt object.
9. VAL-10 V10-19 dependency scenario initially had C already accepted (then it cannot be flagged affected); changed to an unaccepted C as R4 requires.
10. VAL-10 V10-24 duplicate detection counted only valid links; summary now detects duplicate accepted result references independently and reports them invalid too (valid accepted count still uses only valid links).

These were test-code/fixture defects, not validation criteria failures. Logs saved under `evidence/iteration-*` (VAL-08/09/10) and the first successful hc01 run.
