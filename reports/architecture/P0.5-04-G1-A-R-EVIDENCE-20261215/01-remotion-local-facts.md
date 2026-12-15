# VAL-01 — Remotion 本地事实（A-R，2026-12-15）

- 执行时间：2026-12-15（Asia/Shanghai）；工作目录 `/Users/wang/projects/maicut`；HEAD `be24efa5261b88ae700072608dd5da3eddfc460a`。
- 输入基线：CANDIDATE-02 SHA `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`；Human Acceptance Record `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293`。

## 已核对的事实

| 项目 | 结果 |
|---|---|
| root `package.json` | `maicut@0.0.1`；root 的 dependencies/devDependencies **没有** `remotion`/`@remotion/*`（node 读取为 `undefined`）。 |
| `remotion/package.json` | `@maicut/remotion@0.0.1`；dependencies: `@remotion/bundler`、`@remotion/renderer`、`remotion` 均为 **4.0.539**；react/react-dom `^19.0.0`。 |
| 实际安装 | `remotion/node_modules/remotion/package.json` = `remotion@4.0.539`；`@remotion/renderer@4.0.539`；`@remotion/bundler@4.0.539`。 |
| lock | `remotion/package-lock.json` 内 26 个 `@remotion/*` 包版本均为 4.0.539；`remotion/package-lock.json` SHA `85fdf5a569eb77c4e736eaba4356d94f6112a93cddf5e7d996e357f312a3bcd2`。 |
| 实际源码使用 | 21 个 first-party 文件从 `remotion` / `@remotion/*` 导入；含 `remotion/src/Root.tsx`、`Film.tsx`、`renderItem.tsx`、`remotion/scripts/render-document.ts`、`render-incremental.ts` 等。 |
| 渲染入口 | `src/server/render.ts`（139–140 行）调用 `remotion/scripts/render-document.ts` 与 `render-incremental.ts`；没有 `@remotion/cloudrun`/`@remotion/lambda`/cloudrun 依赖命中。 |
| 本地监听 | `src/server/http.ts:1647` 使用 `server.listen(port, '127.0.0.1', ...)`；临时启动时 `lsof` 显示 `TCP 127.0.0.1:8902 (LISTEN)`。 |
| 当前可复核回环 | 见 `05-val21-loopback-evidence.md`：`/health` HTTP200 11 bytes；`/api/docs` HTTP200 11 bytes（临时 MAICUT_DATA）。 |
| 既有外部暴露证据 | `reports/operations/tailscale-funnel-20261215/CLOSURE-REPORT.md` 记录 2026-12-15 关闭 MAICUT 8902 的 Funnel 路由；本 A-R 未重新探测 Tailscale、未操作其配置。 |

## 官方来源/excerpt（fresh fetch；8 个 URL 全部 HTTP 200）

- Fresh fetch 文件见 `remotion-sources/`；URL、字节、SHA-256 与 Batch A 快照相等见 `01-remotion-source-fetch.csv`。
- 安装版本 v4.0.539 的 `LICENSE.md` 与 `remotion/node_modules/remotion/LICENSE.md` SHA 相同（`bd65083b…673`）；其文字称资格含 “a for-profit organization with up to 3 employees”。
- 当前 FAQ：single-person company 可以 Free if total headcount 3 or less；`Can I run an automation under the Free License?` says “automate any number of renders locally or in the cloud”；“launch a SaaS” 与 commercial use 在资格范围内；`Eligibility depends on your company's total headcount`。
- FAQ 限制：`Allowing users to submit any Remotion video, meaning a Remotion project, to your server for rendering` 属不许的用例；`not allowed to let users bring or upload their own Remotion code` 到你的服务。
- `/docs/terms.md` 自我标注 **Upcoming document**，“will take effect upon the release of Remotion 5.0”；`5-0-changes` 说“If you upgrade to Remotion 5.0…”并明确 contractors/founders 计入 headcount。
- `/docs/terms-4-0.md` 是 v4.0 Terms，未出现 TeamSize/Partnerships 字段；`/docs/terms.md` 是 v5.0 upcoming 文档。版本适用性、资格定义与实际使用条款 **仍需 H-02 的 Human/法务确认**，本记录不作法律结论。

## 与 D-01-R1 的范围一致性

- 当前 G1 验收对象 = **Stage1 内部本地版**；仅为自有团队使用、保留原内部使用/不分发/不托管约束。Stage2 内部云端版 / Stage3 外部 SaaS 只进入未来 gate/架构规划，不得套用 Stage1 结论。该文字与 HDR §9.2、CANDIDATE-02 一致。
- HDR §9.2 的 Human 事实（法人 total headcount=1、无 external agency/studio/独立承包商参与同一 Remotion 项目）作为已批准事实声明引用；本次未独立收集人员名单，也未重新测量人数。
- **最终状态：BLOCKED** —— 事实/证据已收集，H-02 尚未得到必要确认；依 CANDIDATE-02 §0.1，BLOCKED 不代表 PASS、不计入 G1 完成条件。只有 H-02 得到足够确认且其他通过条件全部满足才可 PASS。
- 不能把 Stage1 许可结论延伸到 Stage2/Stage3；不能把本记录的证据收集完成当作许可确认。
