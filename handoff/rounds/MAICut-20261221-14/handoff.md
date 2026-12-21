# Project Workbench handoff — MAICut-20261221-14

> 固定版本审查页。请只审查本页指向的 commit；分支名只是导航，不是版本依据。

| Field | Value |
|---|---|
| Project | MAICut |
| Repository | liguanglong11/MAICut |
| Round | MAICut-20261221-14 |
| Commit | `c52b9aa97cbe3597a12ab99db3acaf7f94d933e6` · [commit](https://github.com/liguanglong11/MAICut/commit/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6) |
| Base | `9bc556b40a513fdaaaac428b8b7d3d1b5fabd295` · [compare](https://github.com/liguanglong11/MAICut/compare/9bc556b40a513fdaaaac428b8b7d3d1b5fabd295...c52b9aa97cbe3597a12ab99db3acaf7f94d933e6) |
| Branch | experiment-09-content-intelligence-benchmark-20261221 |
| Mode | delivery |
| Generated | 2026-12-21T05:31:21.909Z |

## Ask

请独立复核E09：1)26条基准来源/权利/family/dev-test划分是否披露充分（非独立family、17无标签、8标签来自authoring records非人工复核）？2)E08单样本8/8→E09 holdout F1 .730/.682（E04 25s .286）是否支持“cut泛化不达可靠”结论？3)外部视觉模型单次匿名接触表C2>B>A能否作为初评而非独立评价体系？是否保留了与Harness自评的冲突？4)真实SUP素材缺失标BLOCKED_BY_HUMAN_DECISION是否恰当？5)最终12问和未验证边界是否清晰？6)P0先改cut/多特征、人工双标注、补OCR/BPM/视觉语义与独立校准，是否下一步优先级合理？

## This Round's changed files

| File | Change | Lines | Bytes | SHA-256 | Links |
|---|---|---:|---:|---|---|
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/E09_REPORT.md`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/E09_REPORT.md) | added | 73 | 8449 | `696043aaa5ae4218e707ab98f4e41c968326b6140d6432161f050ef2b8cc3e3e` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/E09_REPORT.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/E09_REPORT.md) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/README.md`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/README.md) | added | 17 | 1243 | `a635c8683880d89eb135a1262f25ce775f874f732864466248bb10c2ce7bf308` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/README.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/README.md) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/__pycache__/e9_benchmark.cpython-312.pyc`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/__pycache__/e9_benchmark.cpython-312.pyc) | added | 43 | 12722 | `c00d95f705c91edd8e0bc86952a375da4919a1ab6e30b0fbcaac17035ac8cf20` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/__pycache__/e9_benchmark.cpython-312.pyc) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/__pycache__/e9_benchmark.cpython-312.pyc) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/e9_benchmark.py`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/e9_benchmark.py) | added | 73 | 7122 | `57e718e78f87b53e90b8f719d7a0c850b9fb53c835ff0e0fcde223388c849896` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/e9_benchmark.py) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/production/e9_benchmark.py) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC.jpg`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC.jpg) | added | 724 | 250609 | `8ba0f83807ffb077662879e539f36786920cad59ad81baaa8b07ce3d930f7fc4` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC.jpg) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC.jpg) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC_mapping.json`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC_mapping.json) | added | 8 | 133 | `422523f5bf75a5cb7681759eccdf62601085abfa8300310fb8dd7a5053564cde` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC_mapping.json) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_blind_ABC_mapping.json) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_corpus.json`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_corpus.json) | added | 926 | 26443 | `abae2c7a7bc3c9384f2ce86cc9015183789c26e68bc1bb7fa1b1ba598b326432` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_corpus.json) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_corpus.json) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_external_vision_review.json`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_external_vision_review.json) | added | 21 | 874 | `3c78d817925cfc382d374a91a63cdbee334adea89b61e2c330aa370f60487982` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_external_vision_review.json) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_external_vision_review.json) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_generalization_summary.json`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_generalization_summary.json) | added | 105 | 2020 | `23967a9498e027ee3eff1e8166fd27bd57d2febb580ccf6c24d920ea421ccd48` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_generalization_summary.json) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_generalization_summary.json) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/e9_benchmark.log`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/e9_benchmark.log) | added | 27 | 564 | `02517bd69f2b6760501638f7d507217f67e375a29eaa0f3187adfe5818203559` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/e9_benchmark.log) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/e9_benchmark.log) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/qa_summary.json`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/qa_summary.json) | added | 128 | 3500 | `176615a14f25fdfb1be17102c5966d351e15beb5e949bcbfb8b9f1330249f420` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/qa_summary.json) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/qa_summary.json) |
| [`experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/research/E09_SUP_MATERIAL_REQUEST.md`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/research/E09_SUP_MATERIAL_REQUEST.md) | added | 17 | 1520 | `c01c3ece83054cb061bb9b951d6e2ad327981357f110b7793f520e85ad3177de` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/research/E09_SUP_MATERIAL_REQUEST.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/research/E09_SUP_MATERIAL_REQUEST.md) |
| [`state/current.json`](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/state/current.json) | modified | 93 | 6735 | `5c366411f27462904644dba1a689c17be71153020105b5fb38eb39a44e3c440b` | [blob](https://github.com/liguanglong11/MAICut/blob/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/state/current.json) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/c52b9aa97cbe3597a12ab99db3acaf7f94d933e6/state/current.json) |

## Change scope

- This Round's declared changes: **13** file(s) (table above).
- Cumulative base → commit delta: **13** file(s) — [compare](https://github.com/liguanglong11/MAICut/compare/9bc556b40a513fdaaaac428b8b7d3d1b5fabd295...c52b9aa97cbe3597a12ab99db3acaf7f94d933e6). This includes earlier Rounds and is **not** this Round's change list.
- Mode: **delivery**

## Reply format

先写明确的 Verdict 字段（PASS / PASS_WITH_FINDINGS / FAIL），例如 `Verdict: PASS`。

只把**本轮新增** findings 写在 `## Findings` 区域；无新 findings 写 `No new findings.`。历史 Review、引用和已解决说明不要放进该区域。

- F-01: …（文件路径 + 行号）
- F-02: …

## Report files in this publication

| Layer | Report | SHA-256 |
|---|---|---|
| L1 | [L1.md](./L1.md) | `4e8475200483366e44ecd6fbe21ceafc108692f2bc7a7d58527bf7a5a6049404` |
| L2 | [L2.md](./L2.md) | `bd3ceb3e4f2040d291b9b900056df6f6619036d35f21651011106e4fe9fc71cf` |
| L3 | [L3.json](./L3.json) | `0b477a88f88f408be2ff160dd93a6c1063f137306e1a3439defcc405e831ec7d` |

These files are siblings of this page in the same Round directory. The displayed SHA-256 values are the fixed report hashes for this publication; use them to verify the files you read.
