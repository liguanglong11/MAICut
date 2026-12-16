# 05 — VAL-08 Resumed Cases (24 PASS)

**24 newly resumed cases; all candidate assertions passed and R4 gate for VAL-08 is satisfied.**

Full required assertion/forbidden/evidence text is in `01-CASE-RESULTS.csv`; test lines are below.

| Case | Test line | Scenario | Candidate result | Status |
|---|---:|---|---|---|
| V08-01 | val08.test.ts:20 | Initial lease grant on a claimed attempt | PASS | **PASS** |
| V08-02 | val08.test.ts:32 | Grant lease → expire → transfer to B | PASS | **PASS** |
| V08-03 | val08.test.ts:42 | Valid, unexpired current lease holder writes result | PASS | **PASS** |
| V08-04 | val08.test.ts:51 | A lease expires; A then attempts write | PASS | **PASS** |
| V08-05 | val08.test.ts:61 | After expiry B takes over; B writes result | PASS | **PASS** |
| V08-06 | val08.test.ts:72 | Missing, equal, lower or invalid fencingToken write | PASS | **PASS** |
| V08-07 | val08.test.ts:82 | Wrong lease owner or wrong attempt write | PASS | **PASS** |
| V08-08 | val08.test.ts:91 | Two workers simultaneously claim same attempt (controlled barrier) | PASS | **PASS** |
| V08-09 | val08.test.ts:104 | Two workers attempt competing result write for same attempt | PASS | **PASS** |
| V08-10 | val08.test.ts:112 | Worker crash after claim → fake-clock lease expiry → B takeover → A resumes and writes | PASS | **PASS** |
| V08-11 | val08.test.ts:124 | Boundary: before expiry valid; at `now == expiresAt` invalid | PASS | **PASS** |
| V08-12 | val08.test.ts:133 | Lease acquire/renew compare-and-set atomicity with pre-commit/after-first-write faults | PASS | **PASS** |
| V08-13 | val08.test.ts:146 | Token persistence across reload/restart | PASS | **PASS** |
| V08-14 | val08.test.ts:158 | Retry classification transient vs permanent | PASS | **PASS** |
| V08-15 | val08.test.ts:167 | Retry cap + backoff using fake clock | PASS | **PASS** |
| V08-16 | val08.test.ts:176 | Retry exhaustion → dead-letter | PASS | **PASS** |
| V08-17 | val08.test.ts:188 | Manual retry from dead-letter | PASS | **PASS** |
| V08-18 | val08.test.ts:200 | Final: stale/invalid writes + queue done + D-09 gate | PASS | **PASS** |
| V08-19 | val08.test.ts:212 | Cross-Attempt baseline (H-C02 pending): new Attempt after retry gets higher token | PASS | **PASS** |
| V08-20 | val08.test.ts:222 | Old Attempt's Worker holds old token; new Attempt obtains higher token; old Worker resumes write | PASS | **PASS** |
| V08-21 | val08.test.ts:235 | Old token used against new Attempt or another Attempt | PASS | **PASS** |
| V08-22 | val08.test.ts:245 | Token monotonic counter across retry and reload | PASS | **PASS** |
| V08-23 | val08.test.ts:256 | Token domain isolation / scope | PASS | **PASS** |
| V08-24 | val08.test.ts:268 | Fencing-domain declaration is mandatory | PASS | **PASS** |

Evidence: `evidence/vitest-results.json` (title starts with each case ID), `evidence/vitest-verbose.log`; the original 32 PASS evidence is retained as `evidence/prior-32-pass-vitest-results.json`.
