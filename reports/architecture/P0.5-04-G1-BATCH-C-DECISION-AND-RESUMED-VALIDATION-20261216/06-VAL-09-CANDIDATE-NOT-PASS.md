# 06 — VAL-09: 53 Candidate Assertions GREEN, Gate Status BLOCKED (not PASS)

The `research/g1-batch-c/tests/val09.test.ts` candidate suite ran and all **53/53 assertions passed**. It exercises the test-only AcceptanceService: authentication → lookup → Decision ownership → idempotency/fingerprint → authorization → mutable guards → atomic accept/reject; separate ACCEPT/REJECT allowlists; generic cross-identity denial; append-only AcceptanceDecision; audit/rejection links.

**This is not a VAL-09 PASS.** After H-B04 acceptance the VAL-09 gate still requires GAP-09-01/GAP-09-02/GAP-09-03 review resolution and Human sign-off of the results (R4 01 §5, 08 §2). Those conditions are not in the four-decision message and cannot be self-closed. GAP-09-04 remains undecided; GAP-09-05 residual risk is not accepted. All 53 rows therefore have primary status **BLOCKED** with `candidate_assertion_result=PASS` (evidence only).

Never claimed: full elimination of existence side-channel; revoked-read PASS; business revocation/replacement/re-acceptance; broadened H-B04 permissions; or a production AcceptanceDecision schema.

Full rows: `01-CASE-RESULTS.csv` V09-01..V09-53. Test lines/titles in evidence JSON.
