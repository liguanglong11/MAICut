# MAICUT — Production Safety Foundation Remediation (review candidate)

Base source HEAD: `be24efa5261b88ae700072608dd5da3eddfc460a` (local master). Review-parent branch: `review-p0.5-04-g1-batch-c-review-remediation-20261216` head `2df301c8b4e01bdc0327d562fc52aaa99591d98b`.

## Fixes

1. **Persistent render jobs**: durable `dataRoot()/render-jobs.json` (atomic tmp+rename), monotonically increasing job IDs after restart, recovery of history, queued/rendering records become `failed` + `recoveryNeeded` with an explicit message; no success claim. Supports `MAICUT_JOBS_DIR` for isolated job/output directories.
2. **No overwrite**: render goes to a unique temp file; after complete + non-empty it is committed with exclusive hardlink (COPYFILE_EXCL fallback); existing final output aborts; published archive picks a new suffix on collision instead of overwriting.
3. **Read-only public assets**: `stageRenderPublicDir()` copies remotion/public to a temp dir (FICLONE); scripts use that staged publicDir and sync data/assets there; original Git-tracked `remotion/public` is never written. All five render/still entrypoints updated.

## Verification (this machine)

- `npm run typecheck`: exit 0 (root + remotion tsconfig).
- `npm test`: **505 passed, 2 skipped**, 83 passed/1 skipped test files (exit 0).
- Isolated server restart revalidation using temp MAICUT_DATA / MAICUT_JOBS_DIR / MAICUT_OUTPUT_DIR:
  - First run: `job_1` and `job_2` done (different docs), 540×960/30fps/H.264+AAC, decode 0.
  - Stop + restart same env: both historical jobs still listed as `done`.
  - New job after restart: `job_3` (unique), done.
  - SHA-256 job_1 `41d0da68d4234f491c194dbf08aa0663d4342c443e4fd3d0b2342261eee62106` unchanged after restart/third job; job_2 `ae400d2a7fe5b5c442498877ec3897a42db78faf53c51cfcfa9090e0b1306f05` unchanged.
  - `git status` before == after render; `git diff --name-only -- remotion/public` before/after = 0.
- Unit tests added: render persistence/restart/unfinished-recovery/ID collision/temp commit; public staging isolation; publish collision suffix.

## Files (all 11 changed paths; patch in 01-REMEDIATION.patch)

| File | SHA-256 |
|---|---|
| `src/server/render.ts` | `6bc75e5d65b62b32bbc15625a10e623c568004db0e416347279243af364ff7bc` |
| `src/server/output.ts` | `253e3abbe246f83fb014123892a65b8d88f884e273dfa3514b86fad7bc36fc86` |
| `src/assets/store.ts` | `a10bcae0194b5237673a194feb87edcb09a0aac913a8ac7bbef1a051d6857a84` |
| `src/server/render.test.ts` | `725f3f56c757308224bc05f1576665161addcd896388f195e36ead7f50a0b19a` |
| `src/assets/store.test.ts` | `851ef868a5b14e1cf858eb6a3ea7bd4c364917c79d06866938eab9299a3037c1` |
| `src/server/output.test.ts` | `75c7da5b71ec5e47689c6903ecc3d319d459e10593715ca5589bb5d20915fd1e` |
| `remotion/scripts/render-document.ts` | `f7b8da9731a6e6dfdf3049c0e946f893b1c1dc09a0d7033cbbb22e01daec0e75` |
| `remotion/scripts/render-incremental.ts` | `655cc426f77eda0222ba8c88591ea57ac8fca4f51274d13981204b67b01da36b` |
| `remotion/scripts/render-segmented.ts` | `4b7ed5308ef751b45d43ec9f1c5376aaced1a6205763565846f239b8968c4469` |
| `remotion/scripts/render-still.ts` | `13d4598d566d2d1b747baf828ba7f684c105953be221d4e767d784729127bb7f` |
| `remotion/scripts/still-server.ts` | `9300ffc4dabba5d2d050ec8903e01313312e68e54731ce4a99ad6c1ebec52472` |

Publishing this review branch is a test-only/production-safety review candidate; not Phase 1 acceptance and not authorization for next stage.
