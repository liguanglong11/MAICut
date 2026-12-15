# G1-VAL-03 — special dependency and license-review process evidence

- Date: 2026-12-15 (Asia/Shanghai); baseline HEAD `be24efa5261b88ae700072608dd5da3eddfc460a`.
- Direct-dependency ledger: `direct-dependency-license-ledger.csv` (17 manifest dependency records; 15 unique package names; 6 production, 11 development).
- The ledger records `license_declared` from each installed package's `package.json`, installed version, actual LICENSE file path, file bytes, file SHA-256, and first line.

## 1. Direct dependency result (what is fully evidenced)

- **Production dependency records: 6** (root `ioredis`; `remotion` package: `@remotion/bundler`, `@remotion/renderer`, `remotion`, `react`, `react-dom`).
  - 3 MIT (`ioredis`, `react`, `react-dom`)
  - 3 Remotion custom license (`remotion`, `@remotion/bundler`, `@remotion/renderer`; all three installed LICENSE.md files have the same SHA-256 `bd65083b940f61904f6ef298aade918a7cad72a3e35bc406e36fab365844b673`; text says "In Remotion 5.0, the license will slightly change..." and "up to 3 employees")
- **Development dependency records: 11**, 9 MIT + 2 Apache-2.0. They are recorded separately in the ledger (`group=root-dev` / `remotion-dev`) and are not production dependencies.
- **Declared-license coverage: 17/17** (no direct dependency entry has a missing/unidentified declared license). 14/17 allowed by the MIT/Apache-2.0 whitelist; 3/17 are the Remotion custom license requiring the D-01 scope treatment.
- No `inngest`, `bullmq`, `vault` or `SSPL`/`BUSL` token appears in `package.json`, `remotion/package.json`, or `pnpm-lock.yaml`. No direct production dependency uses a forbidden SSPL/BUSL license in these manifests.

## 2. Special dependencies and boundaries

| Item | Actual presence | License evidence / boundary | Result |
|---|---|---|---|
| FFmpeg / ffprobe | `bin/ffmpeg` and `bin/ffprobe` symlinks to local binaries; version `9.1.git-https://www.martin-riedl.de`; configure has `--enable-gpl --enable-version3 --enable-libvmaf` (also x264/x265 etc.) | Official `https://ffmpeg.org/legal.html` snapshot; detailed binary manifest is `02-ffmpeg/FFmpeg-BUILD-MANIFEST.json`. Not LGPL-only: this is a GPL build with version3 flag. | Build facts recorded. Provenance/source tarball/signature/reproducibility **not** established (original risk remains). Boundary use is affected by `05-public-scope` finding. |
| Remotion 4.0.539 + @remotion/bundler / @remotion/renderer | Installed 4.0.539 (not the newer 4.0.550 in P0.5-03 inventory); root/remotion package names are `private:true` | Installed LICENSE.md equals the official GitHub tag v4.0.539 snapshot (same SHA-256); current official web FAQ says total headcount; `/docs/terms` is a **v5.0 upcoming** document; v4.0 terms do not define TeamSize/Partnerships | License text is recorded. Version-vs-current-FAQ ambiguity is a **Human/legal confirmation item**. The public URL finding also affects D-01's approved scope. |
| Redis server | No Redis server/daemon declared in package manifests; `redis-server` not found in PATH; `ioredis` is a client dependency (MIT) | No Redis server license obligation is triggered in this repo today. HDR D-03 rule: if Redis 8+ is used, record the AGPLv3 option or use Valkey (BSD). | Not currently triggered. Must re-check before introducing Redis server. |
| ExifTool | Not in `package.json`; not on PATH; no `src/` reference. Appears only in P0.5-03 candidate inventory (Perl Artistic or GPL per inventory) | Not an active direct dependency, so no live license audit in this batch. | Not adopted; no current obligation. Do not treat inventory as installed. |
| libvmaf and other FFmpeg-linked libraries | `--enable-libvmaf`, `--enable-libx264`, `--enable-libx265` etc. appear in FFmpeg configure output | P0.5-03 inventory records libvmaf as BSD-2-Clause-Patent; this validation did not re-verify each linked-library license. | Flag as **not separately source-verified**; FFmpeg build-level licence facts are recorded in the manifest. |

## 3. License-review process check (subcriterion FAIL)

D-03 verification requirement includes "把每个候选的 license/证据写进 docs/licenses（拟）；PR checklist；升级时重读".

Actual repository evidence (read-only):

- `docs/licenses/` **does not exist**.
- `.github/` (and `.github/pull_request_template.md`) **does not exist**.
- `CONTRIBUTING.md` **does not exist**.
- `package.json` scripts contain **no** license-check script (0 matches).
- There is no recorded license ledger for new/upgraded dependencies before this evidence file; this Batch A evidence is not a new project process.

**Conclusion for G1-VAL-03: FAIL.** The entry inventory of currently-installed direct dependencies is covered and no unknown direct package license was found; but the required *new/upgrade dependency license re-review process is not documented or executable in the repo*. Fixing this needs a separately authorized task (a process/document change); this batch does not create `docs/licenses` or a PR checklist. In addition, the Remotion v4.0.539 text vs current FAQ/v5 upcoming wording needs Human/legal confirmation before using it as a settled licence boundary.

## 4. Explicit limits

- This is a factual license inventory, not legal advice.
- Transitive dependency licences were not exhaustively audited (the HDR requirement is direct production dependencies; no new tool was installed).
- `package.json` in root and `remotion/` has no `license` field; both are `private:true`. That is not proof of any license grant; resolved package licenses are in the ledger.
- No dependency was installed/uninstalled/upgraded; no `docs/licenses` or other production file was created.
