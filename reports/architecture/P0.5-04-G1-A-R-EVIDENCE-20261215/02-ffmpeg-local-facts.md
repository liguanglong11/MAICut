# VAL-02 — FFmpeg 构建与 provenance 本地事实（A-R，2026-12-15）

- 执行时间：2026-12-15（Asia/Shanghai）；cwd `/Users/wang/projects/maicut`；HEAD `be24efa5261b88ae700072608dd5da3eddfc460a`。
- 输入：CANDIDATE-02 SHA `1f6fa3…b12a`；`FFmpeg-BUILD-MANIFEST.json` SHA（见下）。

## 核对结果

| 项目 | 结果 |
|---|---|
| 二进制路径 | `bin/ffmpeg` -> `/Users/wang/.local/bin/ffmpeg`；`bin/ffprobe` -> `/Users/wang/.local/bin/ffprobe` |
| `ffmpeg` SHA-256 / bytes | `9008e1776e4d377d59c039acae4d6bcf74d9992cfe1296caa5e4706557218ae8` / 67,463,136 |
| `ffprobe` SHA-256 / bytes | `e955edd25b4fb57973e53044faf51eaebe5b53130e59d1547f313882600c262c` / 67,255,008 |
| 与 Batch A manifest | 两个 SHA/bytes 与 `FFmpeg-BUILD-MANIFEST.json` 中一致 |
| 版本 | `ffmpeg version 9.1.git-https://www.martin-riedl.de ...`；built Apple clang 14.0.0 |
| flags | `--enable-gpl --enable-version3 --enable-libvmaf` 均在配置内（其余 flags 见 `raw/ffmpeg-version.txt`） |
| `ffmpeg -L` | 二进制自身输出 GPL v3 or later 文本（`raw/ffmpeg-L.txt`） |
| manifest source_identification | `build_provider` 自述 `martin-riedl`；`source_commit_or_tarball`: NOT PROVIDED / not independently verified；`reproducible_build_evidence`: NOT PROVIDED；`signed_by_vendor`: not checked / no signature evidence |
| source archive/signature 搜索 | 在项目及 `/Users/wang/.local` 下 maxdepth 5 搜索 ffmpeg tar/zip/sig/asc 与 COPYING.*v3 **无结果** |

- Manifest: `reports/architecture/P0.5-04-G1-BATCH-A-EVIDENCE/02-ffmpeg/FFmpeg-BUILD-MANIFEST.json`。
- Raw artefacts: `raw/ffmpeg-version.txt`, `raw/ffmpeg-L.txt`, `raw/ffmpeg-binary-sha256.txt`。

## 官方许可来源与要点（2026-12-15，HTTP 200）

- FFmpeg Legal: https://ffmpeg.org/legal.html — 默认 LGPL v2.1+，启用 GPL parts 则 GPL 适用于整个 FFmpeg（这是官方说明原文，不是本验证的法律结论）。
- FFmpeg doxygen LICENSE: https://ffmpeg.org/doxygen/trunk/md_LICENSE.html — `--enable-version3` 会为该次构建激活 v3 许可选项；有 GPL parts 时读 COPYING.GPLv3。
- GPLv3: https://www.gnu.org/licenses/gpl-3.0.txt。
- libvmaf LICENSE: https://raw.githubusercontent.com/Netflix/vmaf/master/LICENSE — “LICENSE - BSD+Patent”；SPDX `BSD-2-Clause-Patent`；文字称其兼容 GPL version 2 并含显式专利授权。此为官方仓库文本。
- 相关来源的 URL/字节/SHA-256 见 `02-ffmpeg-source-fetch.csv`；快照在 `ffmpeg-sources/`。

## 边界与结论

- **当前 Stage1 内部使用边界**：只读本地文件/服务，`http.ts` listen 为 `127.0.0.1`；没有发现对外分发、客户拿软件或对外托管的当前证据路径；但不能把未发现/旧 closure 报告等同于法律许可已确认。
- **不将当前内部结论延伸到云端、第三方云渲染或 SaaS**。四类未来场景（内部云、第三方云、外部 SaaS、二进制/镜像交付）均保持 `NEEDS LEGAL / NEEDS HUMAN DECISION`。
- **最终状态：BLOCKED** —— 构建事实已核，H-03 的许可证适用边界/来源风险尚未得到必要确认；按 CANDIDATE-02 §0.1，BLOCKED 不代表 PASS，也不计入 G1 完成条件。不得以补齐部分技术证据自动判 PASS。
- 未运行渲染/编译/Provider；没有变更二进制或 source。
