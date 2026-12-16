# 03 — Batch C Blocked Cases (2026-12-16)

**116/148 cases BLOCKED — no test invoked.** These are not FAIL; gates remain unresolved. The canonical per-case list is `01-CASE-RESULTS.csv`; this file explains each group.

## H-C01 — VAL-07 capability-dependent 11

**IDs:** V07-11, V07-19, V07-20, V07-21, V07-22, V07-23, V07-24, V07-25, V07-26, V07-27, V07-28.

**Reason:** R4 §1 gate says VAL-07 execution requires **H-C01** for “affected capability-combination cases” and “H-C01-dependent expected rule resolved” before PASS; H-C01 remains OPEN. `06` labels V07-19..28 the R1 capability matrix; V07-11 explicitly has “H-C01 pending”. We conservatively treat those 11 as the H-C01-dependent set and did not execute/pass them. No H-C01 answer is inferred.

- `V07-19..28`: provider capability combination / lookup result rules pending; candidate fail-closed reading is not an accepted Human decision.
- `V07-11`: timeout lookup not-found/ambiguous expected “candidate fail-closed ... H-C01 pending”.

**Effect:** **VAL-07 overall = BLOCKED** (32 PASS / 11 BLOCKED; it is not VAL-07 PASS). Therefore no successor may be started.

## VAL-08 — 24 BLOCKED

All V08-01..V08-24. **Reason:** R4 §1 requires **VAL-07 PASS before execution**; VAL-07 overall is BLOCKED (H-C01), so VAL-08 was not started. Additionally H-C02 remains OPEN for cross-Attempt cases V08-19..24. No VAL-08 test harness was run; no result claim.

## VAL-09 — 53 BLOCKED

All V09-01..V09-53. **Reason:** R4 §1 requires **H-B04 Human decision** (who may ACCEPT / who may REJECT / same group? / record+revoke) before execution. **H-B04 is OPEN**; we did not invent named actors or allowlists, and did not self-authorize any acceptance. No VAL-09 test was run. H-B02 remains OPEN and outside Batch C.

## VAL-10 — 28 BLOCKED

All V10-01..V10-28. **Reason:** R4 §1 requires **VAL-08 PASS AND VAL-09 PASS** before VAL-10 execution; both are BLOCKED. **GAP-10-01** also remains OPEN review (test-only Batch/Item→Task/Attempt/Accepted mapping unaccepted). No VAL-10 test was run.

## Not blocked / not failed

The 32 PASS cases are the VAL-07 H-C01-independent subset (see `04-VAL-07-EXECUTED-CASES.md`). There are **0 FAIL, 0 NOT RUN** in the 148-row result file. “All allowed tests completed” does not mean Batch C is complete: **Batch C completion = false**.
