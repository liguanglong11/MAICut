# MAICUT — P0.5-04 G1 Production Safety: complete-master-baseline review commit

## Baseline and provenance

- Source baseline: local `master` HEAD `be24efa5261b88ae700072608dd5da3eddfc460a` (662 tracked files), verified before branch creation.
- Change sources: `dd55e31eeb5c6e13345cad1a187b8084b85c067a` (production safety foundation),
  `6a1f8a5c2d3912b79359e5b081c6a54a9235ec8e` (P1/P2 review fixes),
  `256bdc2025e93298fd657085724b65f1d7d8bfef` (ENOENT/EACCES final fix).
  Those commits are sparse review snapshots. No review commit was cherry-picked or used as a git parent.
  Their cumulative 11-file code/test state was verified byte-for-byte and transplanted onto the complete master tree.
- New review commit parent is exactly the master baseline above; the commit tree contains the complete master tree plus the 11 validated source/test paths and this 3-file evidence directory.

## Fix set included

- Job state atomic persistence at `dataRoot()/render-jobs.json`, restart history, nextSeq continuation and recovery.
- Render temp output -> non-empty check -> exclusive link commit / COPYFILE_EXCL fallback -> no overwrite; archive collision suffix.
- `stageRenderPublicDir()` + staged publicDir in all five render/still entrypoints (original tracked remotion/public is not written).
- Corrupt/unreadable job state: fail-closed `JobStateError`, original file untouched, writes blocked.
- Direct `readFileSync`; only explicit ENOENT is first start. EACCES/EISDIR/parse/validation errors fail closed.
- COPYFILE_EXCL fallback failure removes only a partial file created by that attempt; pre-existing output is never removed.
- Automatic tests for persistence/restart/recovery, no output overwrite, staged public isolation and state-read boundaries.

## Verification (actual complete master worktree, before commit)

- `npm run typecheck`: exit 0 (root + remotion tsconfig).
- `npm test`: 512 passed, 2 skipped (83 passed / 1 skipped test files), exit 0.
- `git diff --cached --check`: exit 0.
- EACCES test (render.test.ts test 13) really ran under this user: chmod 000 parent made
  `existsSync(stateFile) === false` and `readFileSync` yielded EACCES, asserting fail-closed behavior.
- Master file count: 662. Review commit adds 1 new test file + 3 evidence files and modifies 10 tracked files.

## Files changed from master (11 source/test paths)

| File | SHA-256 |
|---|---|
| `src/server/render.ts` | `99a44c8ad57447b9b2f00f247f87c2e621929a03674e7c04f49fc4be887b2266` |
| `src/server/output.ts` | `253e3abbe246f83fb014123892a65b8d88f884e273dfa3514b86fad7bc36fc86` |
| `src/assets/store.ts` | `a10bcae0194b5237673a194feb87edcb09a0aac913a8ac7bbef1a051d6857a84` |
| `src/server/render.test.ts` | `285bfc6e58045ab9ad4a558b369712206d5f62ea6a1bb74d3e8136f1c79165a7` |
| `src/server/output.test.ts` | `75c7da5b71ec5e47689c6903ecc3d319d459e10593715ca5589bb5d20915fd1e` |
| `src/assets/store.test.ts` | `851ef868a5b14e1cf858eb6a3ea7bd4c364917c79d06866938eab9299a3037c1` |
| `remotion/scripts/render-document.ts` | `f7b8da9731a6e6dfdf3049c0e946f893b1c1dc09a0d7033cbbb22e01daec0e75` |
| `remotion/scripts/render-incremental.ts` | `655cc426f77eda0222ba8c88591ea57ac8fca4f51274d13981204b67b01da36b` |
| `remotion/scripts/render-segmented.ts` | `4b7ed5308ef751b45d43ec9f1c5376aaced1a6205763565846f239b8968c4469` |
| `remotion/scripts/render-still.ts` | `13d4598d566d2d1b747baf828ba7f684c105953be221d4e767d784729127bb7f` |
| `remotion/scripts/still-server.ts` | `9300ffc4dabba5d2d050ec8903e01313312e68e54731ce4a99ad6c1ebec52472` |

Full diff: 01-FULL-BASELINE.patch (zero-context diff; verify with `git apply --unidiff-zero`).
Per-file hashes: 02-FILES-SHA256.txt.
