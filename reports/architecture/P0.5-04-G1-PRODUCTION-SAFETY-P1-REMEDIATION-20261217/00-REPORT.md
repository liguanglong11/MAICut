# MAICut — G1-T2 P1-1 Review Remediation (F-01 / F-02)

- Review round: `MAICut-20261217-03`, review `R-01`, verdict FAIL.
- Original review text (preserved, pending Human confirmation):
  `state/reviews/MAICut-20261217-03/6011742f7857c974d97f7016dfef370ffe71b9e43fdc02dde424bacf8a578528.md`
- Reviewed code commit: `cc4c94fbd723c61445b49fbf9783c5ca48ac7157` (parent `db5612c471315613a5d74a585605f70d90f8c7f6`).
- Remediation parent commit: `6acfd6e0c9624437c178063b292e3404144d93cf`.
- Scope: F-0001 (review F-01, P1) and F-0002 (review F-02, P2) only.
- This is a Harness remediation awaiting ChatGPT re-review and Human acceptance; it is not Human acceptance or formal enablement.

## F-0001 / F-01 (P1) — terminate the detached process group on runChild failure

- Added shared `killRenderProcessGroup()` at `src/server/render.ts:315`: sends `SIGKILL`
  to `-child.pid`, with safe fallback to `child.kill('SIGKILL')` if group signaling fails.
- `cancelJob()` and `runChild.fail()` now use the same helper. The existing settled guard is
  unchanged; error / close / timeout paths still settle once.
- Regression test `src/server/render.test.ts:476` (test 24) runs a real TSX child which
  spawns a long-lived descendant, throws from the stdout onLine callback, and waits until
  both parent and descendant are gone (ESRCH).

## F-0002 / F-02 (P2) — persist completion before optional archive

- Completion state (done / output / stages / doneAt) is now persisted with `saveJobs()`
  **before** calling `publishRender()` (`src/server/render.ts:396-409`).
- The publication result is then assigned and `saveJobs()` persists it.
- `completionPersisted` gates cleanup: if completion persistence fails, the just-committed
  final file is removed (`src/server/render.ts:411`), no archive has been attempted, and
  `stateLoadError` remains latched. Restart sees the prior rendering state and recovers as
  failed with recoveryNeeded.
- Archive is optional: archive failure after completed-state persistence leaves `done` with
  `published: null`. If the post-archive publication save fails, completion already
  persisted stays `done` with its output on disk; restart remains done.
- Regression tests 25–27 (`src/server/render.test.ts:515,547,574`) cover: final completion
  save failure; archive failure; post-archive publication save failure.

## Verification

- `./node_modules/.bin/vitest run src/server/render.test.ts`: **27 passed**.
- `npm test`: **526 passed | 2 skipped** (83 passed | 1 skipped files).
- `npm run typecheck`: exit 0 (root + remotion).
- `git diff --check`: exit 0.
- Fresh APFS-isolated E2E (new temp clone; new empty data/jobs/out): 540p real render
  job_1 done, SHA-256 `f11c03f63906c9e72bcc8f9b4cf27606117784633e0bcd25e6c42e055b34b2fb`,
  archived; stop/restart job_1 remained done; new job_2 done, same SHA; state nextSeq=3;
  both archive files present. Original repo `remotion/public` and tracked code outside
  this remediation were not modified.

## Files

- `src/server/render.ts` (F-01 helper; F-02 ordering)
- `src/server/render.test.ts` (tests 24–27)
- `reports/architecture/P0.5-04-G1-PRODUCTION-SAFETY-P1-REMEDIATION-20261217/00-REPORT.md`
- `reports/architecture/P0.5-04-G1-PRODUCTION-SAFETY-P1-REMEDIATION-20261217/01-F01-F02.patch`
