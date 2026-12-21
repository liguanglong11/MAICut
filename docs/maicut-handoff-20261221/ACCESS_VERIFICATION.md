# 同设备共享访问核验（2026-12-21）

**核验者**：DeepSeek Harness（当前进程）
**时间**：2026-12-21 23:08–23:15 Asia/Shanghai
**23:30 补记**：Round19 的 `state/rounds` publication 已补写（4bd742c6 verified=true），Round19 handoff 与交接文档已提交；下文 'publication=null/未提交' 是 23:15 快照的当时状态。

**结论摘要**：DSH 对本项目可读（实际读取成功）；GitHub 读接口可用；Workbench 读/验证可用；**Astra 是否可读未能直接验证**——未找到 Astra 的 OS 账号/app/launchd 入口，且项目目录 `drwx------`、只有 owner `wang` 可进入。若 Astra 以同一 `wang` uid 运行则可读；若以别的 uid 运行则不可读。**不要把“同设备”当作“同权限”。**

## 1. 真实路径与身份

| 项 | 值 |
|---|---|
| pwd -P | `/Users/wang/projects/maicut` |
| git top-level | `/Users/wang/projects/maicut`（same） |
| host | `MacBook-Pro.local` |
| OS | macOS 27.0.1，Darwin 27.0.0 arm64 |
| user | `wang`，uid=501，gid=20(staff) |
| git remote | `https://github.com/liguanglong11/MAICut.git` |
| branch | `experiment-14-video-intelligence-integration-20261221` |
| HEAD | `614902d2b5e65e6cb015ec7c5df8cc59c94e22d3` |
| status | `2 M` + 创建本目录前 `81 ??`（file-level 420）；加本目录 8 文件后 `82 ??`（file-level 428） |
| tracked M | `handoff/current.md`、`handoff/latest.json` |

**重要**：`git status` 的 81 个 untracked **条目**在创建本目录前已存在（file-level 420；本轮新目录另计，目录条目 +1 到 82；`git ls-files --others --exclude-standard` 文件级 428）。不要为“清理”而 reset/clean。2 个 modified 是此时最新的 handoff pointer。

## 2. 文件权限与可读性

```text
ls -lde:
/Users/wang                 drwxr-x---+  wang staff  (ACL: group:everyone deny delete)
/Users/wang/projects        drwxr-xr-x    wang staff
/Users/wang/projects/maicut drwx------@   wang staff   ← only owner has any access
```

- `/Users/wang/projects/maicut` **mode 700、owner wang**：任何其它 OS 用户不能进入/读取此目录（按 POSIX 权限）。目录路径上没有发现给其它用户的可读 ACL；`ls -lde` 未显示开放的 ACL 条目。
- `dscl . -list /Users` 只有普通用户 `wang`（其余是系统账号）；未发现 `astra` 用户。
- `/Applications`、`~/Applications`、`~/.astra`、`~/Library/Application Support/*Astra*` 无结果；`launchctl list` 无 Astra；`pgrep -fl -i astra` 无结果（`ps` 调用被系统 `Operation not permitted`，进程枚举能力本身受限）。这些是“没找到”，不能证明某处绝对没有 Astra，但**没有可用来做身份/进程验证的对象**。
- `dscl` 还有 `nobody` 等系统账号；按 700 权限，`nobody` 与其它用户无法进入项目目录。
- **结论**：`Astra 能否读` = **条件性（same-uid only）**：Astra 不是以 `wang` 运行时不能读取；本轮未以 Astra 身份实际执行读取，所以不写成“已验证”。

### 本进程 DSH 的实际可读性

在本 session 的 shell 对下列路径逐项 `-r`/`-w` 测试，均为 `rw`（实际可用 read）；读取到的内容已用于本目录的核查：

- `/Users/wang/projects/maicut`、`docs/PROJECT.md`、`state/current.json`
- `experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md`
- `handoff/current.md`、`src/server/render.ts`、`src/server/render.test.ts`
- 也能读 `~/.dsh` 配置、GitHub token 配置（**未打印 token**）

DSH 本 session 的 file policy 当前为 `danger-full-access`（文件系统层面不限制）；这不证明 Astra 的权限。**本次交接只写 workspace 内文档，未测试/执行对 workspace 外的写操作。**

## 3. GitHub / Project Workbench 实际能力

- `git ls-remote --heads origin` 一次返回 **41 个 head**（证明只读远端可达）。随后一次更窄的 `git ls-remote` 在 120s 内挂起（该后台任务已取消），说明网络时快时慢。
- Python `urllib`：`https://api.github.com/repos/liguanglong11/MAICut` 在 1.23s 返回 **HTTP 200**；`raw.githubusercontent.com/.../handoff/current.md` 在 1.33s 返回 **HTTP 200**。
- **没有执行任何 GitHub 写操作**（本任务只读核验；也未发布/未改 main）。
- Workbench：`workbench_context`/`workbench_status`/`workbench_memory_validate` 均成功调用；`workbench_status` 读取本地 state、handoff/latest 与 GitHub publication 信息。`workbench_memory_validate(preflight:true)` PASS，0 errors / 4 warnings（dirty 因 2M+原 81??（+本目录后 82）、AGENTS 大小、3 个大 handoff、6 pending reviews）。
- Workbench 原始记录中的 Round19 项目状态见 `README.md` 的冲突 1；`workbench_status` 的 “Published verified” 不等于 round19 `status_history` 已写 HARNESS_REPORTED。

## 4. 路径清单（Astra 应先验证的 7 项）

| 类型 | 绝对路径 | 存在/大小 | SHA-256 (前16) |
|---|---|---|---:|
| 项目总档案入口 | `/Users/wang/projects/maicut/docs/maicut-handoff-20261221/README.md` | 7156 B | 0368fd932130f524 |
| 最终 PRD | `/Users/wang/projects/maicut/docs/maicut-handoff-20261221/FINAL_PRD.md` | 11669 B | 06348841b2004e6a |
| 当前架构 | `/Users/wang/projects/maicut/docs/maicut-handoff-20261221/CURRENT_ARCHITECTURE.md` | 7433 B | b0070cac0c16d523 |
| 历史实验索引 | `/Users/wang/projects/maicut/docs/maicut-handoff-20261221/HISTORY_INDEX.md` | 9929 B | 4824a0a6987fc69c |
| 失败经验/决策 | `/Users/wang/projects/maicut/docs/maicut-handoff-20261221/FAILURES_AND_DECISIONS.md` | 8918 B | 0c29315e6b09ef05 |
| Astra 任务书 | `/Users/wang/projects/maicut/docs/maicut-handoff-20261221/ASTRA_DEVELOPMENT_TASKBOOK.md` | 8266 B | a7eba4c6a359119d |
| 纠错日志 | `/Users/wang/projects/maicut/docs/maicut-handoff-20261221/CORRECTIONS.md` | 3428 B | 4c6b831bee17b820 |
| 关键源码 | `.../src/server/render.ts` | 480 行 | 87ee16e9fccab4b2 |
| 关键源码 | `.../src/analysis/shots.ts` | 62 行 | bd3ff441bed2d5a8 |
| 关键源码 | `.../src/ingest/video.ts` | 513 行 | 61578ece317a1fb3 |
| 关键源码 | `.../src/schema/document.ts` | 646 行 | 0e1d254dbe6be916 |
| 关键测试 | `.../src/server/render.test.ts` | — | 03179427950cff35 |
| 关键测试 | `.../src/analysis/shots.test.ts` | — | afc6473737ab896f |
| 关键测试 | `.../src/ingest/silent-video.test.ts` | — | 8fbb9c323eb08674 |
| 关键实验报告 | `.../experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md` | — | 4af45a9224b4a42f |
| 当前 current | `.../state/current.json` | — | a1b80786d2ac0bea |
| Round19 record | `.../state/rounds/MAICut-20261221-19.json` | — | 4ad444f710d44660 |
| latest handoff | `.../handoff/current.md` | — | de59eb74ff4265a1 |

> 表格里的 SHA 是写本文件时的 2026-12-21 快照；文件之后修改则失效。这只是**路径存在性+哈希对照**，不是 Astra 实际读取。

## 5. Astra 请先自行核验（只读；不要写）

```bash
cd /Users/wang/projects/maicut
whoami; id
pwd -P; git rev-parse --show-toplevel
git branch --show-current; git rev-parse HEAD
git status --short | awk '{print substr($0,1,2)}' | sort | uniq -c
python3 - <<'PY'
from pathlib import Path
import hashlib
for p in ['docs/maicut-handoff-20261221/README.md',
          'docs/maicut-handoff-20261221/FINAL_PRD.md',
          'docs/maicut-handoff-20261221/CURRENT_ARCHITECTURE.md',
          'docs/maicut-handoff-20261221/HISTORY_INDEX.md',
          'docs/maicut-handoff-20261221/ASTRA_DEVELOPMENT_TASKBOOK.md',
          'docs/maicut-handoff-20261221/FAILURES_AND_DECISIONS.md',
          'docs/maicut-handoff-20261221/CORRECTIONS.md',
          'src/server/render.ts','src/analysis/shots.ts',
          'experiments/EXPERIMENT-14/e14_integration/E14_REPORT.md']:
    b=Path(p).read_bytes()
    print(hashlib.sha256(b).hexdigest()[:16], len(b), p)
PY
```

- 若你运行在不同 uid/账号，大概率会 `EACCES`（目录700）。请**记录具体错误与你的 uid**，不要复制原文件来绕过（也请勿改权限）。
- 若你可以直接读，请把上表 hashes 与你看到的对齐；差异 → 记录 `CORRECTIONS.md`。
- 本轮未能调用 Astra 的程序、无法确认其实际 uid；**这部分保持 UNVERIFIED，等 Astra/Human 复核**。

## 6. 发现限制（必须记录）

- 没有对 Astra 身份的 OS 证据；只验证了当前 `wang` 进程和文件权限。
- 进程枚举 `ps` 被 macOS 沙盒拒绝（Operation not permitted）；`launchctl`/文件名搜索没找到 Astra，不等于证明它不存在。
- GitHub `ls-remote` 出现超时；后来 API/raw 读成功 -> 网络可用但不稳定。
- Workbench 有 2M+原 81??（加本目录 8 文档后 82??）未提交状态；本轮只读，未 commit、未修改 state/review。
- 没有复制项目源码、视频、素材、报告：本目录只增加导航/整理文档。
