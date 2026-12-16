# MAICUT — P0.5-04 G1 Production Safety follow-up (minimal review fixes)

Review base: `dd55e31eeb5c6e13345cad1a187b8084b85c067a` (sparse review snapshot; not treated as the full source repo).
Implementation base: actual local MAICUT working tree on master `be24efa5261b88ae700072608dd5da3eddfc460a` plus the prior production-safety changes.
This follow-up changes only 2 files relative to the review base.

## Fixes

1. **Fail closed on a corrupt/unreadable job state.** `ensureLoaded()` now parses and validates `render-jobs.json`
   (version / nextSeq / jobs shape) before mutating memory. On read, parse or validation failure it keeps the
   original file untouched, records `stateLoadError`, and throws `JobStateError` (`code: JOB_STATE_UNAVAILABLE`,
   `http: 503`). Later calls keep failing and `saveJobs()` refuses to write. It never deletes/recreates/replaces
   the bad file. Valid state, first start without a state file, and normal restart recovery are unchanged.
2. **Clean up a failed COPYFILE_EXCL fallback.** If `linkSync` needs the fallback and `copyFileSync` throws a
   non-EEXIST error, the destination is removed only when no destination existed before the copy began. An
   EEXIST is converted to the existing "refuse overwrite" error and a pre-existing destination is never removed.
   Added an optional fs-ops test seam on `commitRenderedOutput` (no production behavior change).

## Verification

- `npm run typecheck`: exit 0 (root + remotion tsconfig).
- `npm test`: **511 passed, 2 skipped** (83 passed / 1 skipped test files), exit 0.
- `src/server/render.test.ts`: 12 tests pass (6 existing + 6 added):
  - 7 corrupt JSON: JobStateError 503/code, enqueue blocked, original bytes unchanged.
  - 8 unreadable state (EISDIR): blocked, directory/marker untouched.
  - 9 structurally invalid state: blocked, original bytes unchanged.
  - 10 fallback copy failure (ENOSPC): partial destination removed, temp retained.
  - 11 fallback EEXIST: pre-existing destination remains intact.
  - 12 fallback success: destination committed and temp removed.

## Files changed relative to review base

| File | SHA-256 |
|---|---|
| `src/server/render.ts` | `2c990b40f997727c9bd8a3da05ea45c5d32d9df79920f2ea6abdc9b9ea96d790` |
| `src/server/render.test.ts` | `7d1e0a1d9becd5666721154fff9a42bc457e6054ede7270000e439080ba59f9f` |

Not changed: multi-process locks, Redis/Worker/Lease/Fencing, orphan temp cleanup system, staged-public crash
cleanup, CLI output-policy changes, other architecture verification/docs.
