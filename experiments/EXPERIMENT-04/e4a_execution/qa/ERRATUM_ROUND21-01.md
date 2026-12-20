# Erratum — Round21-01 的 MP4 资产漏入 git

- 2026-12-21 01:13 发布 `MAICut-20261221-01` 后，核对 GitHub contents/tree 发现：该轮的公开 handoff/commit **只有文档、SRT、poster、QA，没有两个最终 MP4**。
- 根因：仓库根 `.gitignore:5: *.mp4` 把最终成片静默忽略；`git add experiments/.../e4a_execution` 没有提示跳过。`workbench_handoff_publish` 对当时 commit 的文件验证为 144/144，仍**不意味着未跟踪文件在交付中**。
- 本地 `deliverables/*.mp4` 一直存在、哈希已记录；现在强制 `git add -f` 加入 git。
- **Round21-01 保留作历史（资产不完整，不可作为最终下载来源）；新的 Round21-02 为完整正式交付（包含两版 MP4）。**
- 复核命令：GitHub contents API / `git ls-tree -r HEAD -- experiments/EXPERIMENT-04/e4a_execution/deliverables` 应看到两个 .mp4。实际远端哈希以 `qa/checksums.sha256` 为准。
