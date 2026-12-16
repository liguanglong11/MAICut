# 10 — Publication Correction: README/gaps.ts were NOT modified

During upload, the PicGo GitHub uploader returned `[PicGo SUCCESS]` with a raw URL for an **existing** path but created no commit (its code treats HTTP 422 — missing `sha` for an existing file — as success). Branch head stayed at the prior verified commit. Therefore `research/g1-batch-c/README.md` and `research/g1-batch-c/src/gaps.ts` on this branch are unchanged from the previous execution head; existing Paths were not overwritten.

To avoid using another upload channel, the decision-resumed additions were moved to new files (test-only, no production effect):

- `research/g1-batch-c/README-DECISION-RESUMED.md` — decision-resumed README (the previous README text about the initial 32-PASS snapshot is preserved as history).
- `research/g1-batch-c/src/gaps-decision-resumed.ts` — expanded still-OPEN gap record used by the VAL-09/VAL-10 candidate tests.
- `tests/val09.test.ts` and `tests/val10.test.ts` import `KNOWN_GAPS` from `../src/gaps-decision-resumed`; all other test content is unchanged.

**Erratum to earlier text:** statements in the already-uploaded `00-EXECUTION-REPORT.md` and `08-COMMANDS-AND-EVIDENCE.md` that `README.md` and `src/gaps.ts` were modified are corrected by this file: they were not modified. `00`/`08` remain as originally uploaded; this addendum controls the change list. The manifest is rebuilt for actual files. No production code/schema/config was touched, and no accepted decision/GAP status changed.

After the import-only switch: `tsc` exit 0, all **148/148 candidate assertions pass** again (fresh temp data; `evidence/vitest-results-after-rename.json`, `evidence/vitest-verbose-after-rename.log`, `evidence/typecheck-after-rename.txt`). Gate status stays **67 PASS / 81 BLOCKED**.

No README/gaps content was lost: they remain byte-identical to previous head; the new files carry the resumed text. No main or old branch change.
