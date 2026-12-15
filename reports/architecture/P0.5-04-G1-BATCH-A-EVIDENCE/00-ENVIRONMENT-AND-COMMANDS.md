# Batch A — Execution environment and command record

- Report date: **2026-12-15 (Asia/Shanghai)**; command capture time: `2026-12-15T19:06:46+0800`
- Repo root: `/Users/wang/projects/maicut`; worktree baseline: `be24efa5261b88ae700072608dd5da3eddfc460a`
- `git status --short` at capture: `?? reports/`
- `git diff --name-only` (tracked): `(none)`; `git diff --cached --name-only`: `(none)`
- OS: macOS 27.0.1 (build 26A434); kernel `Darwin 27.0.0 arm64`
- Node: `v20.19.5` (path `~/.local/node/bin/node`; not on default PATH)
- Run mode: **read-only desk verification**; no tests, no render, no PoC, no Provider call, no code/schema/config/database changes.

## Input baseline hashes (verified before and after)

| File | SHA-256 |
|---|---|
| `reports/architecture/P0.5-04-G1-HUMAN-DECISION-RECORD.md` | `ec3bad210946a542f5ec762ed66ea71e423766dd3fccf3ff560a2404b30f3190` |
| `reports/architecture/P0.5-04-decision-register.csv` | `995c20fcf3a68c732732df475f454bed8223f9067eb06212c63dd8b0f369b08d` |
| `reports/architecture/P0.5-04-G1-TECHNICAL-VALIDATION-PLAN.md` | `b69dcc53a4ed501fa5e084f3fcae70075c64d2af8db35a9949a28ec102ddb61d` |
| `reports/architecture/P0.5-04-critical-architecture-decisions.md` | `f71d3164e550bec9a2aeca6d1e6db0afe9cac8135b4fcc5af0a4c9552e3ebfe7` |
| `reports/architecture/P0.5-04-G1-human-review.md` | `5e6839f50dddde5d27dc6ab2a573d1bce4be491c5434131475fa3dc16d4c1adb` |

The plan hash matches the Human-authorized plan SHA-256 (`b69dcc53a4ed501fa5e084f3fcae70075c64d2af8db35a9949a28ec102ddb61d`). The 20/20 approved HDR hash remains `ec3bad210946a542f5ec762ed66ea71e423766dd3fccf3ff560a2404b30f3190`. The decision register CSV remains `995c20fcf3a68c732732df475f454bed8223f9067eb06212c63dd8b0f369b08d`.

## Authorized read-only commands / actions (history summary)

1. `shasum -a 256 <fixed input files>` and `wc -l -c <plan>` — baseline integrity checks.
2. `git rev-parse HEAD`, `git status --short`, `git diff --name-only`, `git diff --cached --name-only` — worktree state.
3. `bin/ffmpeg -version`; `bin/ffprobe -version`; `shasum -a 256 bin/ffmpeg bin/ffprobe`; `stat` on binary/symlink — VAL-02.
4. `curl` to official public pages (Remotion docs, Remotion GitHub tag, FFmpeg legal) — HTTP 200, snapshots saved under `01-remotion-license/` and `02-ffmpeg/ffmpeg-legal.html`. See `source-snapshots.csv`.
5. Anonymous `curl` HEAD/GET to the documented public application URL and `/health` / `/api/docs` — scope check; see `05-public-scope/`. No credentials or cookies sent; no mutating endpoint called.
6. Read-only inspection via Python/`grep` of `package.json`, `pnpm-lock.yaml`, `remotion/package.json`, `node_modules` package metadata/LICENSE files, `src/`, `remotion/src/`, P0.5-01/P0.5-03/P0.5-04 documents — counts and license facts in `03-license/` and `04-renderer-baseline/`.
7. `date`, `uname`, `sw_vers`, `~/.local/node/bin/node -v` — environment record.

## Not done (for the avoidance of doubt)

- No rendering, no test suite, no PoC, no fault injection, no real Provider call, no network call with credentials.
- No `npm/pnpm install`, no dependency upgrade, no `ffmpeg` rebuild/replacement, no code/Schema/config/database/migration/material modification.
- No change to D-01…D-20; no P0.5-05; no Batch B start.
- Local `/tmp` working files were used only to carry fetched public snapshots into this evidence directory; they are not deliverables.
