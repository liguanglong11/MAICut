# Project Workbench handoff — MAICut-20261220-08

> 固定版本审查页。请只审查本页指向的 commit；分支名只是导航，不是版本依据。

| Field | Value |
|---|---|
| Project | MAICut |
| Repository | liguanglong11/MAICut |
| Round | MAICut-20261220-08 |
| Commit | `9077d1195998736c7bde9a8cfe515de4c6b0ac68` · [commit](https://github.com/liguanglong11/MAICut/commit/9077d1195998736c7bde9a8cfe515de4c6b0ac68) |
| Base | `4c6debefe29f3c2974d1abfdce8f0e601d98461a` · [compare](https://github.com/liguanglong11/MAICut/compare/4c6debefe29f3c2974d1abfdce8f0e601d98461a...9077d1195998736c7bde9a8cfe515de4c6b0ac68) |
| Branch | experiment-04-design-20261220 |
| Mode | assessment — report-only; no source-code changes in this Round |
| Generated | 2026-12-20T12:58:06.216Z |

## Ask

请独立审查 EXPERIMENT-04 跨场景视频生产能力挑战「方案设计」（不是请求执行授权；本round无视频/无产品代码）。请重点挑战：1) 5场景（产品广告/门店/个人IP/科普/故事）是否真有区分度且足以检验跨场景视频生产能力？是否缺关键类型？2) 8维0–4锚点、硬门禁、权重、6–8人盲评与通过阈值是否可操作/可区分优劣/避免主观与自我评价？3) 如何区分 MAICut 可重复能力 vs Harness 一次性/外部模型能力（L0–L4、provenance ledger、对照/重复/held-out）是否足够？4) 工具研究是否诚实（2026-12-20公开价、未实测、未知已列）？5) 预算/时长/停止条件与授权边界是否合理，是否可能诱导未授权付费或产出伪成功？6) 09反作弊、08能/不能证明的边界是否清晰？7) 推荐首轮顺序P0→产品广告P1→科普→门店→IP→故事及P0/P1分段授权是否合理？请列出必须修正/建议（如发现）。不要将方案通过等同能力验证或生产授权。

## This Round's changed files

| File | Change | Lines | Bytes | SHA-256 | Links |
|---|---|---:|---:|---|---|
| [`experiments/EXPERIMENT-04/00_EXPERIMENT_04_PLAN.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/00_EXPERIMENT_04_PLAN.md) | added | 100 | 10549 | `883f83aa0e5103ed680103bf15cf8b0d8e6aefd381580ae64c094a2a8aa80b26` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/00_EXPERIMENT_04_PLAN.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/00_EXPERIMENT_04_PLAN.md) |
| [`experiments/EXPERIMENT-04/01_SCENARIO_SELECTION.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/01_SCENARIO_SELECTION.md) | added | 56 | 4744 | `167e8a80f6edff5b05d165ed25a1f55a101da6f09a258c6c2dd3badc0ab4c12e` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/01_SCENARIO_SELECTION.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/01_SCENARIO_SELECTION.md) |
| [`experiments/EXPERIMENT-04/02_SCENARIO_BRIEFS.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/02_SCENARIO_BRIEFS.md) | added | 252 | 20496 | `5d3d79ecf7099654e9289afc4e72fcd9379909a7817b372d1ddb2faf11104e3e` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/02_SCENARIO_BRIEFS.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/02_SCENARIO_BRIEFS.md) |
| [`experiments/EXPERIMENT-04/03_EVALUATION_RUBRIC.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/03_EVALUATION_RUBRIC.md) | added | 156 | 13502 | `1f4babd13d680e616ef2ce8e4f1f7416f72f248a2c857835417324d93a863b85` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/03_EVALUATION_RUBRIC.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/03_EVALUATION_RUBRIC.md) |
| [`experiments/EXPERIMENT-04/04_TOOL_TECH_ROUTE_RESEARCH.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/04_TOOL_TECH_ROUTE_RESEARCH.md) | added | 94 | 13872 | `223d66a0a99908f935964154e76f162e2960cc3ef3889ffec471093ac9260026` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/04_TOOL_TECH_ROUTE_RESEARCH.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/04_TOOL_TECH_ROUTE_RESEARCH.md) |
| [`experiments/EXPERIMENT-04/05_CAPABILITY_ATTRIBUTION.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/05_CAPABILITY_ATTRIBUTION.md) | added | 91 | 7810 | `79eca1c6ab3fac37ff8784b26e763387dae9536061869e315c73653e4188e6d9` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/05_CAPABILITY_ATTRIBUTION.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/05_CAPABILITY_ATTRIBUTION.md) |
| [`experiments/EXPERIMENT-04/06_BUDGET_TIME_RISK.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/06_BUDGET_TIME_RISK.md) | added | 81 | 6958 | `5348bc22709022f37d5fc77fae2482daa9319d8e0b5c82033ef9316161013bfc` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/06_BUDGET_TIME_RISK.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/06_BUDGET_TIME_RISK.md) |
| [`experiments/EXPERIMENT-04/07_EXECUTION_ORDER_AND_NEXT_AUTH.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/07_EXECUTION_ORDER_AND_NEXT_AUTH.md) | added | 69 | 6252 | `b82303168950f57b81a651797798e9f03497dddc892bb59c0f716b198e4fd6db` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/07_EXECUTION_ORDER_AND_NEXT_AUTH.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/07_EXECUTION_ORDER_AND_NEXT_AUTH.md) |
| [`experiments/EXPERIMENT-04/08_WHAT_IT_CAN_AND_CANNOT_PROVE.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/08_WHAT_IT_CAN_AND_CANNOT_PROVE.md) | added | 74 | 6836 | `e4e9d7cb1bfa6bd98bdce9f5942df9509fc0dd4cd2585740de606d58d075a9da` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/08_WHAT_IT_CAN_AND_CANNOT_PROVE.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/08_WHAT_IT_CAN_AND_CANNOT_PROVE.md) |
| [`experiments/EXPERIMENT-04/09_VALIDITY_AND_ANTI_GAMING.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/09_VALIDITY_AND_ANTI_GAMING.md) | added | 84 | 5754 | `195f6b5ed12e3b7fd4901bf1fe84da38d56050156ed181d566549b3380759598` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/09_VALIDITY_AND_ANTI_GAMING.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/09_VALIDITY_AND_ANTI_GAMING.md) |
| [`experiments/EXPERIMENT-04/README.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/README.md) | added | 35 | 2642 | `2678614154a10f8b09247207bcd42e7f58fa35777aa653c9882795a73150965c` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/README.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/README.md) |
| [`experiments/EXPERIMENT-04/research/sources_20261220.md`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/research/sources_20261220.md) | added | 44 | 7848 | `afa46fac506a1f6642b497b9b7ce7996a18dfb92fc32bf9d694489ce174f6861` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/research/sources_20261220.md) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/research/sources_20261220.md) |
| [`experiments/EXPERIMENT-04/research/tool_landscape_20261220.csv`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/research/tool_landscape_20261220.csv) | added | 36 | 5955 | `37fa43d90023e20cac1af7b1ce3ac1ca54f8e5d82eeac4db12f261cdf34c70f3` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/research/tool_landscape_20261220.csv) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/experiments/EXPERIMENT-04/research/tool_landscape_20261220.csv) |
| [`state/current.json`](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/state/current.json) | modified | 93 | 5735 | `7fe9ebc68cabaccf81eaf079c40bafd3f02e23a2140bded695de66eed98c67ea` | [blob](https://github.com/liguanglong11/MAICut/blob/9077d1195998736c7bde9a8cfe515de4c6b0ac68/state/current.json) · [raw](https://raw.githubusercontent.com/liguanglong11/MAICut/9077d1195998736c7bde9a8cfe515de4c6b0ac68/state/current.json) |

## Change scope

- This Round's declared changes: **14** file(s) (table above).
- Cumulative base → commit delta: **14** file(s) — [compare](https://github.com/liguanglong11/MAICut/compare/4c6debefe29f3c2974d1abfdce8f0e601d98461a...9077d1195998736c7bde9a8cfe515de4c6b0ac68). This includes earlier Rounds and is **not** this Round's change list.
- Mode: **assessment** — report-only; no source-code changes in this Round.

## Validation / checks

Design-only audit: 10 numbered docs + README + 2 research files (sources_20261220.md; tool_landscape_20261220.csv 35 rows); 5 scenario briefs each contain 8 required parts; 8 rubric dimensions with 0-4 anchors; weights sum 1.00; 0 placeholders; 0 broken relative links; budget arithmetic checked; no video generated; no paid service; no product code/main change; memory validate PASS. External sources as of 2026-12-20 include Runway Dev pricing page, Google Cloud, Kling, BFL, ElevenLabs, TwelveLabs, HeyGen, DaVinci 21.1 release, etc; caveats on unaudited vendor claims and price conflicts.

## Reply format

先写明确的 Verdict 字段（PASS / PASS_WITH_FINDINGS / FAIL），例如 `Verdict: PASS`。

只把**本轮新增** findings 写在 `## Findings` 区域；无新 findings 写 `No new findings.`。历史 Review、引用和已解决说明不要放进该区域。

- F-01: …（文件路径 + 行号）
- F-02: …

## Report files in this publication

| Layer | Report | SHA-256 |
|---|---|---|
| L1 | [L1.md](./L1.md) | `4c179f943ad2c630a89c9247e43054c40cc30341dbe5b714e5855e807aec2e54` |
| L2 | [L2.md](./L2.md) | `a720d0efba0924df3783c866940d738e2e2d6d0770105b7216367e21ce3a7d7d` |
| L3 | [L3.json](./L3.json) | `5ddf6b8e862574adbd348164d5b97f58938d6408d9b56f1f6d4a38b0c3cda386` |

These files are siblings of this page in the same Round directory. The displayed SHA-256 values are the fixed report hashes for this publication; use them to verify the files you read.
