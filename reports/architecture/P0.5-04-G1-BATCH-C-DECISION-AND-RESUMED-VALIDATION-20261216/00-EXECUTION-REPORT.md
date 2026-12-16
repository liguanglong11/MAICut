# MAICUT P0.5-04 G1 — Batch C Decision-Aware Resumed Validation Report

**Date:** 2026-12-16 (Asia/Shanghai)
**Result: PARTIAL — gate-stopped. 67 PASS / 0 FAIL / 81 BLOCKED / 0 NOT RUN.**

- **Decision record:** `reports/architecture/P0.5-04-G1-BATCH-C-HUMAN-DECISION-RECORD-20261216/00-DECISION-RECORD.md` (H-C01 ACCEPTED; H-C02 ACCEPTED; H-B04 ACCEPTED; H-B02 PARTIAL_ACCEPTED — record immutability only).
- **Candidate harness execution:** 148/148 assertion tests passed (5 files), tsc 0, Batch B 71/71 — evidence only. It does **not** override the R4 gate statuses below.
- **Gate-valid status after the four decisions:** **PASS 67 / FAIL 0 / BLOCKED 81 / NOT RUN 0**. **Batch C is not complete; STOP at open gates.**
- **VAL-07 PASS 43/43; VAL-08 PASS 24/24; VAL-09 BLOCKED 53/53; VAL-10 BLOCKED 28/28.**

## 1. Per-VAL result (primary status = R4 gate after decisions)

| VAL | Total | Prior status | PASS | FAIL | BLOCKED | NOT RUN | Gate result |
|---|---:|---|---:|---:|---:|---:|---|
| VAL-07 | 43 | 32 PASS / 11 BLOCKED | 43 | 0 | 0 | 0 | **PASS** — H-C01 accepted; 11 resumed cases green |
| VAL-08 | 24 | 24 BLOCKED | 24 | 0 | 0 | 0 | **PASS** — VAL-07 PASS + H-C02 accepted |
| VAL-09 | 53 | 53 BLOCKED | 0 | 0 | 53 | 0 | **BLOCKED** — H-B04 accepted but GAP-09-01/02/03 reviews & result sign-off remain unresolved |
| VAL-10 | 28 | 28 BLOCKED | 0 | 0 | 28 | 0 | **BLOCKED** — VAL-09 not PASS; GAP-10-01 remains OPEN |
| **Total** | **148** | 32 PASS / 116 BLOCKED | **67** | **0** | **81** | **0** | **NOT COMPLETE** |

`01-CASE-RESULTS.csv` and `02-CASE-RESULTS.json` have the unique primary status per case and the evidence pointer. `candidate_assertion_result=PASS` on 148 rows is separately labeled evidence, **not** a PASS status for VAL-09/10.

## 2. What was actually executed

- Full candidate test run: **148/148 passed**, 5 test files, exit 0 (fresh temp `MAICUT_DATA`). TypeScript: exit 0. Batch B accepted-test regression: **71/71**.
- VAL-07: original 32 PASS evidence retained unchanged; **11 H-C01 cases added** (`val07-hc01.test.ts`) and passed → 43/43.
- VAL-08: **24 H-C02/lease cases added** (`val08.test.ts`) and passed → 24/24.
- VAL-09: **53 candidate acceptance cases added** (`val09.test.ts`) and passed at assertion level, but the VAL-09 entry gate is still unresolved (other GAP reviews + Human sign-off), so status remains **BLOCKED**; no PASS claim.
- VAL-10: **28 candidate Batch/Item cases added** (`val10.test.ts`) and passed at assertion level, but the predecessor is BLOCKED and GAP-10-01 is OPEN; no gate-valid result; status remains **BLOCKED**.
- No `FAIL`, no skipped tests; no real Provider/key/business data/network; test-only tmp data. No production code/schema/DB/config/dependency/environment changes.

## 3. Gate reasoning (do not skip)

The four accepted decisions resolve only their stated scope. R4 gate text still requires, for **VAL-09**, that GAP-09-01, GAP-09-02 and GAP-09-03 design reviews are resolved, and that Human signs off role/process **and validation results**; the Human message accepts H-B04 policy but does not resolve those independent gaps or sign off these results. GAP-09-04 remains undecided and GAP-09-05 residual risk is explicitly not accepted (no elimination claim). Therefore VAL-09 **must stay BLOCKED** even though its candidate assertions are green. See `03-GATE-RESULT-AND-REMAINING-BLOCKED.md`.

VAL-10 requires VAL-08 PASS and VAL-09 PASS; VAL-09 is BLOCKED; GAP-10-01 still OPEN design review. Therefore VAL-10 stays **BLOCKED**. We did not label candidate assertions PASS, did not change any decision, did not close any GAP, and did not accept GAP-09-05 risk.

## 4. Deliverable files

- `01-CASE-RESULTS.csv` — all 148 rows, primary gate status + prior status + candidate assertion + requirements + block reason + evidence.
- `02-CASE-RESULTS.json` — same machine-readable + summary.
- `03-GATE-RESULT-AND-REMAINING-BLOCKED.md` — gate quotes, exact blockers, needed next decisions.
- `04-RESUMED-VAL-07-HC01.md` — the 11 resumed H-C01 cases.
- `05-RESUMED-VAL-08-HC02.md` — the 24 resumed H-C02/lease cases.
- `06-VAL-09-CANDIDATE-NOT-PASS.md`; `07-VAL-10-CANDIDATE-NOT-PASS.md` — green candidate evidence but BLOCKED gate.
- `08-COMMANDS-AND-EVIDENCE.md`; `09-ITERATION-NOTES.md`.
- `evidence/vitest-results.json` (148 candidate passes), `evidence/vitest-verbose.log`, `evidence/typecheck.txt`, `evidence/batchb-regression.log`, `evidence/commands.txt`, `evidence/run-metadata.json`, `evidence/prior-32-pass-vitest-results.json`.
- Decision candidate record: separate directory above (00 record, 01 CSV register, 02 change note).
- Test-only additions: `research/g1-batch-c/src/{hc01,lease,retry,acceptance,batch10}.ts`, `tests/{val07-hc01,val08,val09,val10}.test.ts`, `tests/val10-helpers.ts`, modified `src/gaps.ts` and `README.md`; original 32-case test file unchanged.
- `10-PUBLICATION-MANIFEST.csv` (added after publication), `11-PUBLICATION-VERIFICATION.md`.

## 5. Stop / next decisions needed

**STOP — this delivery is validation results only, not production implementation authorization nor G1 pass.** To move beyond:
1. Review GAP-09-01 (required reason/audit), GAP-09-02 (idempotency key/fingerprint), GAP-09-03 (decidedAt responsibility); then Human sign-off of validation results. (GAP-09-04 still undecided; GAP-09-05 residual risk must not be silently accepted.)
2. After VAL-09 PASS, review GAP-10-01 Batch/Item test mapping for VAL-10.
3. GAP-07-02 remains OPEN; H-B02 business revocation/replacement/re-acceptance remains OPEN.
