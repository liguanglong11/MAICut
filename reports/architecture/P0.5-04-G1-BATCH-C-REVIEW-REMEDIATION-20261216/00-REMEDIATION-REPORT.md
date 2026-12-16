# MAICUT P0.5-04 G1 — Batch C Review Remediation (Test-only) — 2026-12-16

**Scope:** P1 H-C02/VAL-08 resource-level fencing remediation; P2 GAP-09-01 registry + README consistency. Baseline: `f4cd6fe7844215d9dbbf42974ac5ac7614f11faa`. New branch: `review-p0.5-04-g1-batch-c-review-remediation-20261216`.

**Remediation completed; validation evidence re-run. Batch C is still NOT complete.**

## L1 — Status summary

| Item | Result |
|---|---|
| P1 H-C02/VAL-08 gap | **FIXED** in test-only `LeaseFence.validateWrite`: resource-level max-token check added; 4 supplementary tests V08-25..28 added; no existing assertion removed/weakened |
| P2 GAP registry/README | **FIXED**: GAP-09-01 restored from R4 definition; all seven still-OPEN gaps retained; README points to actual `src/gaps-decision-resumed.ts` |
| VAL-08 final Gate status | **PASS** — all 24 R4 VAL-08 cases re-run PASS; prerequisites remain; remediation resolves the validation gap. 4 supplementary VAL-08 assertions also PASS |
| VAL-07 Gate | **PASS** — 43 unchanged (original evidence retained) |
| VAL-09 | **BLOCKED** 53 — not unblocked by this remediation |
| VAL-10 | **BLOCKED** 28 — not unblocked by this remediation |
| R4 gate counts | **67 PASS / 0 FAIL / 81 BLOCKED / 0 NOT RUN** (unchanged) |
| Candidate assertions | **152/152 PASS** = 148 baseline + 4 supplementary, 5 files; not the same as Gate status |
| TypeScript | `tsc --noEmit -p research/g1-batch-c/tsconfig.json` exit 0 |
| Batch B regression | **71/71 PASS**, exit 0 |
| Remaining OPEN | GAP-07-02, GAP-09-01, GAP-09-02, GAP-09-03, GAP-09-04, GAP-09-05, GAP-10-01 all still OPEN; H-B02 business revocation/replacement/re-acceptance remains OPEN |

**VAL-08 gate basis:** R4 gate requires VAL-07 PASS, H-06, H-C02 accepted, all VAL-08 pass criteria and no fail trigger. Those prerequisites remain true; the review-identified validation gap (missing resource-level max token check at the authoritative boundary) is now fixed; all original 24 assertions pass unchanged plus supplementary proofs. No lower criterion or new Human decision was used. VAL-09/VAL-10 stay blocked for the previously recorded independent reasons.

**Boundary:** test-only reference model, **not** Redis/database/production fencing and not a production architecture claim. No real Provider/key/business data/network. H-C02 accepted semantics are unchanged (per protected write resource monotonic tokens; writer rejects old token).

## L2 — Core changes (paths)

| File | Change |
|---|---|
| `research/g1-batch-c/src/lease.ts` | add `STALE_RESOURCE_TOKEN`; validateWrite compares token against `maxByResource(resource)`; add simulated authoritative `authorizeWrite()` |
| `research/g1-batch-c/tests/val08.test.ts` | append V08-25..28; original 24 tests/assertions untouched |
| `research/g1-batch-c/src/gaps-decision-resumed.ts` | restore GAP-09-01 accurately; all 7 OPEN gaps retained |
| `research/g1-batch-c/README-DECISION-RESUMED.md` | correct active gap file reference; reflect 28 VAL-08 tests / 152 candidate assertions / remediation |

Detailed: `04-P1-FENCING-REMEDIATION.md`, `05-P2-GAP-REGISTRY-README-FIX.md`. Updated case results: `01-CASE-RESULTS.csv` (148 R4 rows; gate status unchanged) and `02-SUPPLEMENTARY-VAL08-CASES.csv` (4 new supplementary cases, not gate-counted). Summary: `03-RESULTS-SUMMARY.json`.

## L3 — Evidence

- Commands and evidence index: `06-COMMANDS-AND-EVIDENCE.md`.
- `evidence/vitest-results.json` — 152/152; `evidence/vitest-verbose.log`; `evidence/typecheck.txt`; `evidence/batchb-regression.log`.
- `evidence/baseline-148-vitest-results.json` — original baseline result for comparison.
- `evidence/diff-from-baseline.patch` — exact code/doc diff from baseline head.
- `evidence/gap-registry-check.json`, `evidence/baseline-verification.json`, `evidence/run-metadata.json`.
- Publication: `08-PUBLICATION-MANIFEST.csv`, `09-PUBLICATION-VERIFICATION.md`.

**Stop here — test-only remediation candidate delivery only. Not G1 pass, not VAL-09/10 pass, not Batch C closure, not production implementation authorization. Wait for ChatGPT independent review and Human next decision.**
