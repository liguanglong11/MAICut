# production 目录 / 证据与体积说明

本目录是 EXPERIMENT-02 的工程证据，包含：最终成片（duplicate of DELIVERABLES）、逐 shot MP4、overlay PNG、voice/audio WAV、脚本、QA 结果、音频测试、contact sheet。

**提交到 Git 的范围**：`DELIVERABLES/`（含两个成片）、`research/` 文档与自制的媒体研究联系表、`strategy/` 文档、本目录下的脚本/overlay/QA/日志/小体积 TTS 测试。
**未进入 Git（留在本机；文件大或版权未授权）**：
- `production/*/shots/*.mp4`（约 93MB，逐 shot 中间片；脚本可重建）
- `production/*.wav`（voice/audio mix；未压缩中间音频，约 34MB）
- `production/douyin/*.mp4`、`production/xiaohongshu/*.mp4`（与 DELIVERABLES 成片相同；避免重复入库）
- `source_candidates/pexels_extra/*` 与 `../EXPERIMENT-01/source_candidates/*`（Pexels License 原始素材，未入库；见 research/media_manifest.csv）
- `research/wanning_official_report_images/` + 官方图片联系表（**版权未授权，仅研究阅读，绝不成片**）
- `production/preview` 早期试作与 `production/test`（小体积但为试作）
- `production/audio_tests/*.mp3` 的实际试音文件虽小（约 684KB），**已保留并随库提交**。

**重建**：素材见 `research/media_manifest.csv`（需从 Pexels 重下，公开端点 `https://www.pexels.com/download/video/<id>/`）；TTS 需 edge-tts 7.4.2 + 网络（脚本 `tts_probe.py`）；FFmpeg 9.1 + Python/Pillow/numpy；见 `build_*.py` 与 `build.log`。
