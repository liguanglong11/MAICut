# MAICut · 拆片助手 Video DNA 能力考古与迁移审计

**日期** 2026-12-21 · **状态** SELF_REVIEW_PASS（Harness内部） · **不修改main、不重构、不覆盖原始DNA**

## 先看这三份

1. **[AUDIT_REPORT.md](AUDIT_REPORT.md)** — 完整考古、数据结构、当前实测、迁移结论、最终12问。
2. **[CAPABILITY_MATRIX.md](CAPABILITY_MATRIX.md)** — 每项能力的旧/新证据、七态迁移结论、下一步。
3. **[qa/qa_summary.json](qa/qa_summary.json)** — 机器可读摘要与边界。

## 核心结论（一句话）

**旧版 Video DNA 能力有真实代码/真实111个DNA产物证据；迁移到当前 MAICut 后基本丢失。当前本地真正能用的是 `/api/ingest/video` 把有口播的视频转成 ASR句→talking/字幕/原声 document，不是 Video DNA 拆片助手；`library.html` 的“拆解”是静态演示，M9“学节奏”本地无路由、外部400 ASR不可用。**

## 两条旧资产（不能混为一条）

- `~/Coze/Drive/砚坪乐脚本/pages/workbench.html`（SHA `9853408f…`）：六函数 + 七拍DNA prompt + script/模板 + localStorage；`buildScript/injectAll/fitTotal/diffShots/mergePatch/applyTemplate` 已按源码逐行核验。
- `~/Coze/Drive/AI导演渲染服务/03_拆片/`：`analyze.py` v1.3.2 + `TEARDOWN_METHOD` + 111个 `dna_*.json`（真实字段：scenes/color/audio/text/visual/production/semantic/layers/分镜层/v2）；旧README自述24条现役，现役集合本轮未核实。
- 两者没有相互引用；故不称“一条 Coze 工作流”。

## 当前真实运行结果

- → **201 成功**: E04 25s广告 →7句，E02抖音33.8s→10句，E02小红书61.8s→22句。产物只有 talking composite/audio/caption（无视觉/DNA）。
- **422 NO_SPEECH**: E06产品6s、E04品牌证据片44.1s、E06综合19s（无口播不能分析）。
- **M9学节奏**：当前repo本地 `POST /template/learn`=404；默认外部host存在但两次均400“ASR不可用（volc未授权 / whisper python3 ENOENT）”。
- **质量问题**: 当前doc时间线按最后一句截尾（25→19.433；33.8→28.9；61.8→59.867s）；ASR句数被叫shots（原镜数9/8/6 vs 当前10/22/7）。`QUALITY_REGRESSION`。

## 证据

- `evidence/old_snapshot/`：workbench.html、TEARDOWN_METHOD.md、sample DNA、analyze.py
- `evidence/old_dna_manifest.json`：111条 DNA 的 hash/大小/字段覆盖
- `evidence/old_function_snippets.txt`、`evidence/old_assets_summary.json`
- `evidence/current_evidence_locations.md` + `evidence/current_runtime_results.json`
- `evidence/ingest_*.json`、`doc_*_ingest.json`、`template_learn_*`

## 边界与未验证

未访问旧Coze线上工作流图/未重跑旧analyze.py/未做同源旧新A/B/无ASR WER/无VLM ground truth；旧DNA现役24未核实。本轮没有付费、没有新模型采购、没有修改main/原DNA数据、没有发布功能。
