# 06 — Batch B Evidence Index and Integrity Record (2026-12-16)

## 1. Archive identity

| Item | Value |
|---|---|
| Archive | `reports/architecture/P0.5-04-G1-BATCH-B-VALIDATION-20261216/` |
| Execution date | 2026-12-16（Asia/Shanghai） |
| Authorized scope | H-06 Batch B — G1-VAL-05, G1-VAL-06, G1-VAL-14 only |
| Final canonical test result | **71 passed / 71 total; 0 failed; 0 pending; 0 todo**; Vitest `success=true` |
| Git baseline | local HEAD `be24efa5261b88ae700072608dd5da3eddfc460a`; origin/main (R3) `d390d10effb2d920da16ea9ba4f3429fda037fad` |
| Test-only workspace | `research/g1-batch-b/`; snapshot in [`evidence/test-only-workspace/`](evidence/test-only-workspace/README.md) |
| Production code/config/dependency change | none (working tree changes only `?? reports/` and `?? research/` before publication) |

No real Provider/API key, network, production DB/data or credential was used. The only fake-provider interactions are scripted in-memory outcomes; `vi.spyOn(globalThis, 'fetch')` in V14-11 observed zero calls.

## 2. Archive file map

| Path | Purpose |
|---|---|
| `00-README.md` | entry point and result-at-a-glance |
| `01-HUMAN-DECISION-AND-ACCEPTANCE-RECORD-20261216.md` | H-B01, H-B03, H-06 decision/acceptance record (written before execution) |
| `02-VAL-05-VALIDATION-REPORT.md` | VAL-05 report (36/36) |
| `03-VAL-06-VALIDATION-REPORT.md` | VAL-06 report (19/19) |
| `04-VAL-14-VALIDATION-REPORT.md` | VAL-14 report (16/16; H-B03 exception qualified) |
| `05-BATCH-B-COMPLETION-REPORT.md` | completion, authorization boundary, blockers, stop point |
| `06-EVIDENCE-INDEX-AND-INTEGRITY.md` | this integrity record |
| `evidence/validation-summary.json` | all 71 case IDs/status and category counts parsed from final Vitest JSON |
| `evidence/vitest-full-results.json` | raw final Vitest JSON reporter output |
| `evidence/vitest-full-run.log` | raw final verbose Vitest output |
| `evidence/environment.json` | cwd, HEAD, Node/OS/tool versions, env/commands, result summary |
| `evidence/typecheck.log`, `evidence/typecheck.exit` | final isolated `tsc --noEmit` result (exit 0; empty log = no diagnostics) |
| `evidence/temp-data-dir.txt` | temp `MAICUT_DATA` path used in canonical run |
| `evidence/test-only-workspace/` | complete test-only snapshot: `src/`, `tests/`, `design/`, configs, README |
| `evidence/development-iterations/` | retained logs of initial harness/fixture/test-binding failures and reruns (see §5) |
| `evidence/SHA256SUMS.csv` | SHA-256/size manifest for archive files (all except this manifest itself) |

## 3. Key evidence SHA-256 anchors

| File | SHA-256 |
|---|---|
| `evidence/validation-summary.json` | `8cdeefd1784d797d18570295e45063b81715c6218b07d4b26fe2af15466d70fe` |
| `evidence/vitest-full-results.json` | `c94a77a83b39560d4ba31ca2ebee533c9a4bb45d819d864c0f516a241a8e4487` |
| `evidence/vitest-full-run.log` | `da5db627e8112b98bc12a7da87f7b5ad946267084eb757634cc2c0ad3ed938a9` |
| `evidence/environment.json` | `89a2c2f31a29de041d8493e5504f4b0f645e9abaff7858f1ebe918b48220263e` |
| `evidence/typecheck.exit` | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `evidence/typecheck.log` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` (empty, no errors) |

The full hash manifest is `evidence/SHA256SUMS.csv`; it covers all archive files except itself, sorted by path. The manifest itself cannot contain its own hash. All report/evidence links are relative links in this archive.

## 4. Integration and reproducibility record

- Canonical command (from repo root):
  ```
  DATA=$(mktemp -d /tmp/maicut-batchb-data-XXXXXX)
  NODE_ENV=test BATCHB_NETWORK_DISABLED=1 MAICUT_DATA="$DATA" \
    ./node_modules/.bin/vitest run --config research/g1-batch-b/vitest.config.ts \
    --reporter=verbose --reporter=json --outputFile=/tmp/maicut_batchb_full_results.json
  ```
- Actual temp path from canonical run: `/tmp/maicut-batchb-data-XY3px4` (recorded in `evidence/temp-data-dir.txt` and `environment.json`). It is synthetic empty-temp data, not production data.
- Typecheck command: `./node_modules/.bin/tsc --noEmit -p research/g1-batch-b/tsconfig.json`; exit 0; no diagnostics (`typecheck.log` empty).
- Run metadata: Node `v20.19.5`, Vitest `2.1.9`, TypeScript `5.9.3`, Zod `3.25.76`, tsx `4.23.15`, npm `10.8.2`, darwin arm64, macOS 27.0.1. See `environment.json`.
- Final Vitest result: 4 test files, 71 tests, 71 passed, 0 failed, 0 pending/todo, `success: true`. Start UTC `2026-12-16T07:06:33.286Z` = 15:06:33.286 +08.
- VAL-05: 36 (5 DOC + 12 POC + 19 RJ); VAL-06: 19; VAL-14: 16. Evidence: `evidence/validation-summary.json`.
- Repro schema/probe details are in the test-only snapshot README; the local `research/g1-batch-b` and its archived copy are byte-identical (copied after the final run).

## 5. Test-development iterations — retained, not hidden

Initial test-harness runs were not all green before correction; logs are retained under `evidence/development-iterations/`:

| Iteration log | First run outcome | Root cause / correction |
|---|---|---|
| VAL-05 | 29/31, 2 assertion failures | harness error: an extra missing-source assertion selected a state guard (INVALID_STATE); RJ-14 compared against pre-success snapshot instead of the same Attempt after its legal SUCCEEDED transition. Test expectations corrected; no criterion weakened |
| VAL-06 | 16/19, 3 setup errors | fixture created a different-task attempt in another store (NOT_FOUND); a transition check ran on a new empty store; immutable-change test reused identical acceptedAt. Fixtures corrected |
| VAL-14 | 7/16, 9 failures | `invokeProvider` called an extracted method with no receiver (`this` undefined → INTERNAL). Fixed to bind the provider instance; after fix 16/16 pass |
| VAL-05 DOC | first 2/5, second 4/5 | content-check literal/case/cross-line regex mismatches; assertions aligned to the written design; final 5/5 pass |

**No R3 acceptance criterion was changed or relaxed.** The final canonical run (after corrections) is the source of the 71/71 result; earlier failures remain recorded and are not rewritten. No production code or production data was involved in any iteration.

## 6. Integrity verification & publication

- Local integrity: from this archive root, run `python3 evidence/verify-sha256.py`. It reads `evidence/SHA256SUMS.csv` and compares every listed file's sha256/bytes; all listed files were hashed after the final report contents were finalized. The test-only workspace snapshot was compared to the local `research/g1-batch-b` copy.
- **Local integrity result: 39/39 files checked, failures=0** (manifest excludes itself; verifier executed on the final contents).
- Publication: use only the MAICUT PicGo workflow and a dedicated temporary path override for this archive; no Git push/GitHub CLI/SSH. After publication, each file is checked by Contents API + anonymous Raw + local SHA-256 equality; each commit must contain only its expected one file and the commit chain must add only this archive. The immutable commit/link record is returned with the completion message (the manifest cannot contain its own post-publication commit).
- This integrity record does not claim a human acceptance of the validation results; ChatGPT independent review and a separate Human decision remain the stop condition.

**Status: evidence indexed; awaiting ChatGPT review and Human acceptance.**
