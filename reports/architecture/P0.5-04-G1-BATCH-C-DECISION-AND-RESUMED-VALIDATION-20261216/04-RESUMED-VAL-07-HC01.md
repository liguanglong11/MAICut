# 04 — VAL-07 Resumed H-C01 Cases (11 new PASS; total 43/43 PASS)

**11 newly resumed cases; all candidate assertions passed and R4 gate for VAL-07 is satisfied.**

Full required assertion/forbidden/evidence text is in `01-CASE-RESULTS.csv`; test lines are below.

| Case | Test line | Scenario | Candidate result | Status |
|---|---:|---|---|---|
| V07-11 | val07-hc01.test.ts:24 | Timeout lookup returns not-found/ambiguous | PASS | **PASS** |
| V07-19 | val07-hc01.test.ts:40 | Provider capabilities independently declared: lookupSupported and requestIdempotent boolean profiles (2×2) | PASS | **PASS** |
| V07-20 | val07-hc01.test.ts:52 | Timeout: lookup=true, requestIdempotent=true | PASS | **PASS** |
| V07-21 | val07-hc01.test.ts:72 | Timeout: lookup=true, requestIdempotent=false | PASS | **PASS** |
| V07-22 | val07-hc01.test.ts:86 | Timeout: lookup=false, requestIdempotent=true | PASS | **PASS** |
| V07-23 | val07-hc01.test.ts:98 | Timeout: lookup=false, requestIdempotent=false | PASS | **PASS** |
| V07-24 | val07-hc01.test.ts:109 | Lookup returns found-success | PASS | **PASS** |
| V07-25 | val07-hc01.test.ts:123 | Lookup returns found-failure | PASS | **PASS** |
| V07-26 | val07-hc01.test.ts:137 | Lookup returns in-progress | PASS | **PASS** |
| V07-27 | val07-hc01.test.ts:151 | Lookup returns not-found | PASS | **PASS** |
| V07-28 | val07-hc01.test.ts:163 | Lookup ambiguous/error | PASS | **PASS** |

Evidence: `evidence/vitest-results.json` (title starts with each case ID), `evidence/vitest-verbose.log`; the original 32 PASS evidence is retained as `evidence/prior-32-pass-vitest-results.json`.
