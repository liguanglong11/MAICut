# 11 — Publication Verification (decision-resumed validation)

**This is the final file commit. The manifest state below is before this document.** This delivery is a validation-result package only: gate status **67 PASS / 81 BLOCKED**, candidate assertions **148/148 green** (evidence, not gate PASS for blocked VALs).

## 1. Branch / commit identity at manifest state

- Review branch: `review-p0.5-04-g1-batch-c-decision-and-resumed-validation-20261216`
- Base main: `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` (unchanged)
- Base previous execution branch head: `a8333ebec86b3e7dc56a11fe23923def5fdc3bac` (unchanged)
- Manifest-stage head: `b4b776807862cf99e03ebe83f7143d63b0c649b4` — https://github.com/liguanglong11/MAICut/commit/b4b776807862cf99e03ebe83f7143d63b0c649b4
- Parent: `19c99e4e8e898af42b0d1e38ab00a2ef38b05192`
- Tree SHA: `4941a267f38406cd446f3c46c4239c1646414f43`
- Compare main…head: https://github.com/liguanglong11/MAICut/compare/fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5...b4b776807862cf99e03ebe83f7143d63b0c649b4
  - state: **ahead 73 / behind 0 / 73 commits / 73 files, all `added`**. 31 files from the prior execution branch + 41 newly added decision/resume files + manifest = 73. All paths are inside `reports/architecture/P0.5-04-G1-BATCH-C-DECISION-AND-RESUMED-VALIDATION-20261216/`, `reports/architecture/P0.5-04-G1-BATCH-C-HUMAN-DECISION-RECORD-20261216/`, or `research/g1-batch-c/`.
- After this verification file: final branch head is the commit containing this file (parent is manifest commit `b4b77680…`); read `git/refs/heads/review-p0.5-04-g1-batch-c-decision-and-resumed-validation-20261216`/GitHub commit page for it. Expected total after this file: 74 commits / 74 files from main.

## 2. Publication verification performed

- All 41 manifest-listed files: one file per commit; Contents API bytes == anonymous Raw bytes == local bytes; SHA-256 and bytes equal manifest; commit parent chain continuous from previous execution head `a8333eb…` via manifest state.
- `10-PUBLICATION-MANIFEST.csv`: 41 rows, 29777 bytes, SHA-256 `48294392d4daf9ba7b0272257b4c0342c1b8e435d924d1ab56c8495e34962400`, commit `b4b77680…`; all 41 rows matched local files. Manifest does not list itself or this verification file. Per-file `purpose`, `immutable_commit`, blob URL and raw URL are columns in the manifest.
- Baseline untouched: main `fc2f7c1f…`; previous execution branch `a8333eb…`; R4 plan `86544b10…`; R3 `a6f01fd6…`. No merge of R4 plan branch; no PR/merge/tag; no production code/schema/DB/config/dependency/environment change.

## 3. Required correction (read with this document)

During publication, PicGo's GitHub uploader returned `[PicGo SUCCESS]` for two **existing** paths while GitHub returned 422 and created no commit (the uploader swallows 422). Branch head did not change. No existing path was overwritten. The decision-resumed README/gaps were therefore added as new files and the VAL-09/VAL-10 tests import the new gap file; the original README and gaps.ts remain byte-identical to the previous execution head. See `10-PUBLICATION-CORRECTION-AND-FILE-NAME-CHANGE.md` (erratum). Earlier statements in uploaded `00`/`08` saying README/gaps were modified are superseded by that erratum and this manifest; actual change set contains **zero modified files**, only new files.

Final test after the import switch: `tsc` exit 0, 148/148 candidate assertions pass; gate status **does not change** (67 PASS / 81 BLOCKED). The latest evidence is `evidence/vitest-results-after-rename.json`; the original evidence files are retained.

## 4. File purpose map

All 41 files before the manifest have a `purpose` column in `10-PUBLICATION-MANIFEST.csv` (decision record, case results, gate blocker report, resumed case docs, commands/evidence, test-only sources/tests, iteration logs). The manifest itself and this verification file are publication-control files not listed in the manifest.

**No accepted decision/gap was closed by publication. H-B04/H-C01/H-C02 accepted in the decision record; GAP-09-01, GAP-09-02, GAP-09-03, GAP-09-04, GAP-09-05, GAP-10-01, GAP-07-02 remain OPEN; GAP-09-05 residual risk is not accepted. VAL-09 and VAL-10 remain BLOCKED.**
