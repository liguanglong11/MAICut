# MAICUT P0.5-04 G1 — Batch C Validation Execution Report (2026-12-16)

**EXECUTION RESULT: PARTIAL; STOPPED AT UNRESOLVED GATES — BATCH C NOT COMPLETE.**

**Statuses: 148 cases = 32 PASS / 0 FAIL / 116 BLOCKED / 0 NOT RUN.**

## 1. Executive summary

Human formally authorized Batch C execution in this task (H-06 for this test-only run). Baseline was verified before work: `main` `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`, R4 head `86544b10bdc4f903caf79526fc547f42317e7f84`, R4 manifest 12/12 local hashes match; pre-existing workspace changes (`?? reports/`, `?? research/`) were not overwritten or discarded; no tracked file was dirty.

- **Executed**: 32 VAL-07 cases that do not depend on H-C01; all 32 PASS in a fresh temp-data Vitest run (1 file, 32 passed, 0 failed).
- **Blocked**: 116 cases because R4 gates/preconditions are unresolved. H-C01 blocks 11 VAL-07 cases; **VAL-07 overall is BLOCKED (not PASS)**. VAL-08 (24) is blocked by unmet VAL-07-PASS prerequisite (and H-C02); VAL-09 (53) is blocked by H-B04 OPEN; VAL-10 (28) is blocked by both predecessors (and GAP-10-01). No successor was started.
- **No FAIL**, no PARTIAL PASS for a whole VAL; no “all PASS” claim. **Batch C completion = false** (148 explicit statuses exist, but permitted tests are only the allowed subset, and essential gates remain).

## 2. Per-VAL status

| VAL | Total | PASS | FAIL | BLOCKED | NOT RUN | verdict |
|---|---:|---:|---:|---:|---:|---|
| VAL-07 | 43 | 32 | 0 | 11 | 0 | **BLOCKED** (32 PASS on non-H-C01 subset; H-C01 cases blocked) |
| VAL-08 | 24 | 0 | 0 | 24 | 0 | **BLOCKED** (VAL-07 PASS prerequisite unmet; H-C02 OPEN) |
| VAL-09 | 53 | 0 | 0 | 53 | 0 | **BLOCKED** (H-B04 OPEN) |
| VAL-10 | 28 | 0 | 0 | 28 | 0 | **BLOCKED** (VAL-08+VAL-09 PASS unmet; GAP-10-01) |
| **Total** | **148** | **32** | **0** | **116** | **0** | **Batch C NOT COMPLETE** |

**Coverage:** 148/148 have an explicit status; 32/148 (21.6%) were actually executed and passed; 116/148 (78.4%) were blocked before any test invocation. No test result was inferred from a plan or static review.

## 3. Why this is the legally valid execution set

- R4 §1 gate for VAL-07: `H-C01` is required for affected capability-combination cases and their expected rule must be resolved before PASS. **H-C01 is OPEN.** We identified V07-11 and V07-19..V07-28 (11) as H-C01-dependent; this is documented in `06-OPEN-DECISIONS-AND-DEVIATIONS.md` §3. The other 32 VAL-07 cases do not require H-C01 and were executed.
- R4 gate for VAL-08: **VAL-07 PASS before execution**. VAL-07 overall is BLOCKED, so VAL-08 was not started. H-C02 also remains OPEN (cross-Attempt cases V08-19..24).
- R4 gate for VAL-09: **H-B04 Human decision before execution**. H-B04 remains OPEN (who ACCEPT, who REJECT, same group, record/revoke). No named roles/allowlists were invented. VAL-09 was not started.
- R4 gate for VAL-10: **VAL-08 PASS AND VAL-09 PASS**; both blocked. GAP-10-01 remains OPEN. VAL-10 was not started.
- No waiver exists; no gate was skipped to “complete 148”. The gates are in R4 at the accepted commit.

## 4. What was actually run (VAL-07 subset)

32 VAL-07 cases executed by `research/g1-batch-c/tests/val07.test.ts` (Vitest 2.1.9, fresh temp `MAICUT_DATA`):

- outbox/attempt transaction and atomicity across pre-commit/after-first-write faults (V07-01..03,16,17);
- duplicate delivery, success/after-ACCEPTED protection, crash/writeback and timeout/lookup (V07-04..10,12,15);
- AttemptCallEvidence identity, requestId/attempt-key/scope/append-only/coverage and V07-13 relationship (V07-13,14,29..43);
- final D-09 state boundary accepted ≤1 (V07-18).
All 32 test assertions passed; selected all non-H-C01 VAL-07 cases (list in `04-VAL-07-EXECUTED-CASES.md`). No VAL-08/09/10 harness/test was executed (scope stopped by gates).

**Commands:** see `05-COMMANDS-AND-EVIDENCE.md`. Key results: Vitest exit 0, 32 passed; tsc exit 0, no diagnostics; Batch B regression (after correcting invocation env) 71/71. Test harness defects found before final run are recorded in `07-ITERATION-NOTES.md`; none was a R4 criterion failure.

## 5. Failures / blocked root causes

- **No final test FAIL.**
- 116 BLOCKED fall into four gate classes: 11 H-C01/VAL-07 capability; 24 VAL-08 predecessor; 53 H-B04/VAL-09; 28 VAL-10 predecessor. Full per-case reason and evidence location are in `01-CASE-RESULTS.csv`; group detail is `03-BLOCKED-CASES.md`.
- Development-only failures (2 test-code failures, 1 regression command env omission) are separately recorded in `07-ITERATION-NOTES.md` and evidence logs; they were not counted as PASS/failure status and were corrected without weakening any assertion.

## 6. Files / evidence

- `01-CASE-RESULTS.csv` — **148 rows**, per case fields: status, assertion, actual result, block reason, execution method/evidence.
- `02-CASE-RESULTS.json` — same content machine-readable + summary.
- `03-BLOCKED-CASES.md`; `04-VAL-07-EXECUTED-CASES.md`.
- `05-COMMANDS-AND-EVIDENCE.md`; `06-OPEN-DECISIONS-AND-DEVIATIONS.md`; `07-ITERATION-NOTES.md`.
- `evidence/` — Vitest JSON/verbose, typecheck, Batch B regression before/after, commands, metadata, baseline validation.
- Test code: `research/g1-batch-c/` (see its `README.md`); no production imports.
- 08-PUBLICATION-MANIFEST.csv and 09-PUBLICATION-VERIFICATION.md are the publication artifacts (uploaded after this body).

## 7. Open decisions / gaps / completion

- **OPEN unchanged:** H-B04, H-C01, H-C02, H-B02; **GAP-07-02, GAP-09-02, GAP-09-03, GAP-09-04, GAP-09-05, GAP-10-01**. **H-06** fulfilled only by this task's Human execution authorization; not a decision on any OPEN item.
- No accepted decision was changed; no production code/schema/DB/config/dependency/environment; no real Provider/key/data; no Batch D/E/F/P0.5-05; no PR/merge/tag; main unchanged.
- **Batch C completion = false.** Await ChatGPT independent review and Human decisions (H-C01 first; H-B04 for VAL-09; etc.). Test PASS is not production implementation approval and not Human acceptance of results.

**STOP — execution stopped at gates; do not start next batch.**
