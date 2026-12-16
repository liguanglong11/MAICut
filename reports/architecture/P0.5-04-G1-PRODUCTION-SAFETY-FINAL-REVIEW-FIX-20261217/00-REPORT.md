# MAICUT — P0.5-04 G1 Production Safety final-review boundary fix

Review parent: `6a1f8a5c2d3912b79359e5b081c6a54a9235ec8e` (the previous sparse review snapshot; not the full source repository).
Implementation source: actual local working tree on master HEAD `be24efa5261b88ae700072608dd5da3eddfc460a`.
This follow-up changes only 2 files relative to the review parent.

## Fix

`ensureLoaded()` now calls `readFileSync(file, 'utf8')` directly instead of gating on `existsSync(file)`.
Only an explicit `e.code === 'ENOENT'` is treated as first start / absent state file. EACCES, EISDIR,
JSON parse errors and structural validation errors all fail closed through the existing
`stateLoadError` + `JobStateError` path (`code: JOB_STATE_UNAVAILABLE`, `http: 503`). The original
state file is never written or deleted on these errors; enqueue and job lookups remain blocked.

## Tests

- `npm run typecheck`: exit 0 (root + remotion tsconfig).
- `npm test`: **512 passed, 2 skipped** (83 passed / 1 skipped test files), exit 0.
- `src/server/render.test.ts`: 13 tests pass. New test 13 sets data-dir permissions to 000, verifies
  `existsSync(stateFile) === false` while `readFileSync` is EACCES, then asserts listJobs/enqueueRender
  fail closed and the state file remains unchanged.
- Existing tests 7-9 still cover corrupt JSON, EISDIR and invalid shape; tests 1-4 cover normal first
  start / persistence / restart recovery.

## Git baseline finding (read-only)

- `master` HEAD: `be24efa5261b88ae700072608dd5da3eddfc460a` (662 tracked files).
- Previous review commit `6a1f8a5c2d3912b79359e5b081c6a54a9235ec8e`: 296 tree files; 651 master files
  are absent (e.g. package.json, src/server/http.ts, docs/PROJECT.md, tsconfig.json).
- Therefore the review branch is a sparse review snapshot, **not** a complete project source delivery.
  It must not be handed off as the full repository for continued development.
- Proposed minimal re-publication (awaiting confirmation): create a new review branch from the actual
  full master baseline `be24efa...`, apply the already-validated 11-file change set as one immutable
  commit on that complete tree, leave the existing sparse review branches untouched, then verify the
  new commit parent/tree/file list and content hashes before any handoff.

## File hashes

| File | SHA-256 |
|---|---|
| `src/server/render.ts` | `99a44c8ad57447b9b2f00f247f87c2e621929a03674e7c04f49fc4be887b2266` |
| `src/server/render.test.ts` | `285bfc6e58045ab9ad4a558b369712206d5f62ea6a1bb74d3e8136f1c79165a7` |
