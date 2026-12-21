# EXPERIMENT-06 · Professional Creative Intelligence & Autonomous Cinematic Production
> **最终状态：SELF_REVIEW_PASS（Harness内部，交付/证据/执行自审）；能力/专业审美结论 NOT PROVEN；无盲评/专业评审（NOT OBTAINED）；E04 UNRESOLVED。**

**LUMA fictional · Harness-only R&D · 内部实验片段 · 不发布 · 无付费 · 未改main**
**E04/E05 历史保持；E04自审仍 UNRESOLVED。**

## 主要交付

1. **[E06_COMPREHENSIVE_QuietLight_18s.mp4](deliverables/E06_COMPREHENSIVE_QuietLight_18s.mp4)** — 19.0s / 456f / 1920×1080 / 24fps / AAC，综合内部样片（intro→空间→Quiet Focus→动态→家居→end）
2. [E06_S1_PRO_QuietFocus_6s.mp4](deliverables/E06_S1_PRO_QuietFocus_6s.mp4) — 产品广告 PRO（6s/144f，4镜、eased push、标题、调色、音轨）
3. [E06_S2_PRO_SpaceUnhurried_3p5s.mp4](deliverables/E06_S2_PRO_SpaceUnhurried_3p5s.mp4) — 商业空间 PRO/诊断修复（3.5s/84f，2.5D K=.055→.018）
4. [E06_S3_PRO_RoomSlow_2p5s.mp4](deliverables/E06_S3_PRO_RoomSlow_2p5s.mp4) — 家具家居 PRO（2.5s/60f，MyBuild室内→detail）
5. [E06_S4_PRO_DynamicBalance_5s.mp4](deliverables/E06_S4_PRO_DynamicBalance_5s.mp4) — 动态产品 PRO（5s/120f，hero→eased转台→detail）
6. [E06_CONCEPT_BuiltToBend_6s.mp4](deliverables/E06_CONCEPT_BuiltToBend_6s.mp4) — 同产品另一创意方向
7. **四个基础版对照**：`evidence/baseline/BASE_S1...mp4` … `BASE_S4...mp4`（E05原版，3.0/2.5/2.0/2.0s）；已复制到`deliverables/`为`E06_BASE_*.mp4`
8. [S2诊断前后对照](deliverables/e6_s2_before_after.jpg) · [PRO contact](deliverables/e6_pro_contact.jpg) · [详细E05/E06对照报告](01_RESEARCH_REPORT.md)

## 报告/证据

- [01 · 综合研究报告与最终8问](01_RESEARCH_REPORT.md)
- [02 · 评价、QA、成本、返工](02_EVALUATION_AND_QA.md)
- [专业方法论研究（来源/证据分级）](research/01_PROFESSIONAL_METHODS.md)
- [Agent能力设计/schema](research/02_AGENT_CAPABILITY_DESIGN.md)
- [三个创意方向 treatments](research/03_CREATIVE_DIRECTIONS.md)
- [可执行能力 JSON](production/e6_capabilities.json) · [诊断 JSON](qa/e6_diagnosis.json) · [QA summary](qa/qa_summary.json)

## 实际验证了什么

- **方法论→可执行**：把brief/受众/信息/禁项、光色、景别/镜头目的/运动/节奏、诊断/修改/再验证写成结构化字段和文件；不是只写一篇“摄影知识”。
- **实际作品对照**：四类场景均有E05基础版与E06方法论版，使用同一LUMA/E05素材；另做Built to Bend概念方向与19s综合版。
- **审美诊断闭环**：发现S2的2.5D柱边/玻璃拉伸；参数K=.055→.018、lateral5→1.2（约最大采样位移31.4→9.8px）；重做3.5s版本有前后对照。自评改善，**没有盲评/客观光流验证**。
- **返工/技术QA**：修掉逐镜黑场、综合片无音轨、音频过低（−34.8→−22.8 LUFS）；所有新片decode0。

## 不能说的

- **没有证明**“专业审美/导演能力已通过”或“比普通工具调用更专业”：没有盲评、专业人评、外部模型评分、受众测试。
- 没有自动场景理解/自动光相机匹配/泛化：E05的B主图/环境仍是手工设置；E06复用一种环境/产品。
- 4K/多视角/完整广告片/品牌发布没有；S2/S3仍是animatic/实时CG级；S4角度±8°、背景静止。
- 本轮**没有新图片/视频AI调用**；全部由E05素材重剪/调色/标题/音轨；没有付费/API/云GPU。
- 自动化只是脚本化的后期/声音/编码/QA，不是全自主策划与自动审片。

## 怎么重跑

```bash
python3 production/make_e6_pro.py          # needs Pillow/numpy: harness python
python3 production/refinish_e6_pro.py        # removes per-shot fades, adds audio; then +12dB audio pass if desired
```
实际运行使用 `/Users/wang/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/bin/python3`。
`production/make_e6_audio.py`生成原创pad。渲染无新模型。
