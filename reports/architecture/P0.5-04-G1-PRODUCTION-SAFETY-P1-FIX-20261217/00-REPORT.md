# MAICUT — P0.5-04 G1 P1-1/P1-2 Review Fix

Baseline: `db5612c471315613a5d74a585605f70d90f8c7f6` (parent `be24efa5261b88ae700072608dd5da3eddfc460a`, tree `556cc6a6fddabc679a16c4296009d91e3814af10`).
This change set is based only on that baseline plus the two files below. Review branch: `review-p0.5-04-g1-production-safety-p1-fix-20261217`.

## P1-1 — persistence failure safety boundary

- `saveJobs()` now wraps mkdir/write/rename in one failure boundary; any failure sets `stateLoadError`
  and throws `JobStateError` (`JOB_STATE_UNAVAILABLE`, HTTP 503), so no later job API can use the
  in-memory state as normal. Temp cleanup remains in the catch.
- `enqueueRender()` writes the doc first, mutates map/queue, then performs one `saveJobs()`; on any error
  it rolls back map, seq, queue entry and the doc it created. It calls `void pump()` only after the
  queued state was persisted and returns only then (HTTP 202 is not reached on enqueue persistence failure).
- `pump()` is now wholly inside try/catch/finally. `running/currentJobId/runningChild` are reset in
  finally for both sync and async errors. On `stateLoadError` it does not guess/persist success or
  failure and does not start another queued job; it logs and exits the loop fail-closed.
- `runChild()` catches exceptions thrown by `onLine` in the stdout/stderr data handlers, kills/rejects
  the promise instead of allowing an uncaughtException, and guards all settle paths.
- Small test seams: `__setStateWriteFsForTests`, `__setRunChildForTests`, `__getRenderRuntimeForTests`.

## P1-2 — MAICUT PicGo persistent config

- Backup: `/tmp/picgo-maicut-config.pre-p1fix-20261217.json` (bytes identical to original).
  Pre-change config SHA-256: `029b10e07ea6c392922c0a387b8f2cea97c470392d374484faf2e2810f28ee35`.
- Pre-change fields: `picBed.github.branch = main`, `uploader.github.configList[0].branch = main`;
  both `path = reports/architecture/`.
- Post-change config SHA-256: `c9cd614afba8c5e562ed519a1e158f9929995a8b7115568bd36ca8a6decc9c5e`.
  Both branch fields are now `review-p0.5-04-g1-production-safety-p1-fix-20261217`; repo, path, token and all other fields unchanged.
- Target branch existed before the config edit (created at baseline `db5612c471315613a5d74a585605f70d90f8c7f6`), so the configured default
  upload target no longer points to main.

## Verification

- `npm run typecheck`: exit 0 (root + remotion).
- `npm test`: 522 passed / 2 skipped (83 passed / 1 skipped files), exit 0.
- `src/server/render.test.ts`: 23 tests passed (13 prior + 10 failure-boundary cases).
- `git diff --check`: exit 0.
- Isolated real E2E (fresh clone; temp MAICUT_DATA/JOBS_DIR/OUTPUT_DIR): job_1 done, stop/restart
  returned job_1 done, new job_2 done, state nextSeq=3. job_1 SHA-256
  `f11c03f63906c9e72bcc8f9b4cf27606117784633e0bcd25e6c42e055b34b2fb` unchanged after job_2.
  Clone `git status` before==after; clone `git diff --name-only -- remotion/public` empty.
- Worktree protection: only `src/server/render.ts` and `src/server/render.test.ts` changed; prior
  untracked reports/research files were untouched.

## File hashes (final content)

| File | SHA-256 |
|---|---|
| `src/server/render.ts` | `d28834f10b0852ff75196f987665d9ef678d88f9e5d8774218f5dac9b47bb370` |
| `src/server/render.test.ts` | `35360ea225f3afdf86b6c26d1e6958863378f0687f1941eea36a464ff1b735a9` |
| `01-P1-FIX.patch` | `1a5e8280c07008e2a17a42806485f345a2d59f1b905def7615a5be09a64e4036` |
