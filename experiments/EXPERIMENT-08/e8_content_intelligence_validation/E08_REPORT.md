# EXPERIMENT-08 · Content Intelligence Validation

**2026-12-21 · 分支 `experiment-08-content-intelligence-validation-20261221`**  
**最终自审状态：SELF_REVIEW_PASS（Harness内部交付/证据/局限自审）**；非独立验证；无付费、未改main、未覆盖旧DNA。继承E05/E06/E07与MAICut-20261221-11审计；E07无盲评、旧111 DNA不是ground truth、ingest曾截尾、ASR句≠镜头、E05 2.5D拉伸的结论均保留。

## 0. 一句话

本轮把“视频理解”从ASR-only推进了一个**可测量的本地基线**（帧差cut检测在E02抖音上8/8内切点命中、0假阳性，关键帧/颜色/响度可复现）；做了B1 SUP两平台/B2空间的**既有素材再编辑迁移**；并对E07 C做了“过暗”诊断和真实修订（平均亮度57.275→65.852，+15.0%）。**仍没有盲评、专业评审、真实受众或业务效果数据，不能声称方法论/DNA被因果验证，也不能声称已完成三类独立新创作。**

## 1. 新视频理解基线（真实运行）

实现：`production/e8_video_understand.py`；输入E02抖音33.8s，已知9镜边界（[0,2.6667,7.5,11,15.4,19.7333,23.7667,26.6333,30.9333,33.8]）。

- 探针：duration **33.8s**、1080×1920、30fps。
- cut检测原型：6fps、64×64灰度帧，mean abs frame diff，阈值.075，±2帧局部峰、0.8s NMS。
- 检出8个内切点：2.333、7.5、10.833、15.333、19.667、23.667、26.5、30.833s；对真实8个内边界在±0.7s内**8/8命中，0假阳性，recall=1.0，precision=1.0**（这是这个样本/容差上的结果，不等于通用精度）。
- 输出9个代表关键帧（按检测段中点）到 `evidence/keyframes/`；客观色彩：mean brightness .194、mean saturation .089；音频：integratedLUFS −15.3、peak −0.9dBFS。
- **局限**：阈值是在同一条E02上调的→有过拟合风险；仅一个视频/一个画幅；6fps会漏短镜；宽容差±0.7s较宽；没有OCR/镜头运动/主体/景别/VLM语义；不代表完成video understanding。
- **对旧能力**：旧DNA的scenes/cuts有91文件，但无统一时间锚/置信度；新基线提供time/measurement可审计，但仍需跨样本盲评。旧111 DNA不可当ground truth。

## 2. 跨行业迁移（B1/B2）—可播得实际视频，但来源要分清

### B1 产品广告→雨林SUP体验

- **E02原有视频是公开视频/Pexels式的“示意素材”**（视频 metadata 自述 illustrative Pexels footage, not Wanning on-site）；不是真实商户现场拍摄，也不是真实客户业务记录。**因此B1只能做“概念演示/既有素材迁移”，不能是真实营销效果验证。**
- 新文件（本轮真实再剪，source为E02既有真实成片，未生成新画面）：
  - [E08_B1_SUP_Douyin_transfer_12s.mp4](deliverables/E08_B1_SUP_Douyin_transfer_12s.mp4)：E02抖音0–12s + 新hook叠字“雨林 SUP · 先看体验，再看滤镜。”，1080×1920/30fps/12s。
  - [E08_B1_SUP_XHS_transfer_15s.mp4](deliverables/E08_B1_SUP_XHS_transfer_15s.mp4)：E02小红书0–15s + 新hook“第一次去雨林桨板，先问清 6 件事。”，1080×1440/30fps/15s。
- 迁移的“方法”而非文案：SUP重体验=先给体验/安全/教学承诺；抖音强hook/快节奏/行动，小红书问题式清单/收藏。**未做真实咨询→预约转化测试，无业务数据。**
- 真实素材缺口：缺少实拍商户/教练/游客授权素材；当前是公开示意 + 旧E02成片，不冒充实拍。

### B2 产品广告→商业空间宣传

- [E08_B2_Space_transfer_3p5s.mp4](deliverables/E08_B2_Space_transfer_3p5s.mp4)：以E06 S2 PRO（E05 AI生成环境 + 2.5D/3D素材）3.5s为底，加入“把灯放对地方，空间才开始说话。”的编辑句。
- **性质：AI生成环境的再编辑概念片**，不是真实商业空间实拍；旧E05 2.5D深度拉伸限制仍在（E06已减参数但没有消除）。不可称已证明可用于真实客户空间营销。

## 3. Critic诊断→修改→再检查（实际闭环）

- 发现：E07 C（大字冲击/暗夜复古）mean brightness **57.275/255**，比E07 A 72.269、B 102.434更暗。诊断：为了暗夜风格压太黑，产品表面/细节可读性下降；这是不依赖主观的亮度证据。
- 修改：`production/e8_transfer_and_revision.py` 对E07 C施加 `eq=brightness=0.055:contrast=1.04:saturation=1.15`，保留cut/文本/audio，输出 [E08_C2_revised_brighter_6s.mp4](deliverables/E08_C2_revised_brighter_6s.mp4)。
- 再检验：mean brightness **65.852**（+8.577，约+15.0%）；仍低于A/B；6.000s/144f/1080p/24fps/AAC and decode0。**这只证明指定诊断被客观修正，不证明审美或商业效果提升；无盲评/外部/人评。**
- 自动质检：新4个视频全部 ffprobe规格正确、ffmpeg full decode=0；未做VMAF/SSIM等质量基准。
- 当前是没有外部模型的；尝试外部评价/盲评=**NOT OBTAINED**（无可用无付费凭证/人评）；不得用Harness自评替代。

## 4. A/B/C与Video DNA增益

- E07同条件A/B/C 6s（同LUMA/同素材/同24fps/同ambient）：A通用4镜、B历史七拍7镜、C B+真实旧DNA大字冲击/仪式开箱/CTA暗夜。E08没有新做另一组ABC，只做了C→C2修订。
- E07 Harness自评：B/C开头/末镜CTA更明确，C更像短视频但更暗，A视觉最稳；**无盲评/受众/商业数据，不能证明方法论/DNA带来因果增益。** E08亮度修订是唯一客观改善证据（仅亮度指标）。
- DNA的**新增价值只能提出机制假设**：Qingshu DNA提供“大字冲击/仪式道具开箱/CTA/暗夜复古”等可迁移moves，B没有；但本轮未做C vs B blind或complete outcome test，**不能判定DNA带来超过方法论的增益**。
- 新规律：只作为**未验证假设**记录，例如“跨品类迁移要先保留‘仪式化开箱’的动作证据，不以暖色/产品参数照搬”；无任何表现数据，不能写为已验证方法论。

## 5. 历史方法论匹配和缺口

- 既有7位21公式/K1–K7/10规则可用于B的结构：A1式“钩子→兑现→证据→爽点→呼吸→代入→动作”。旧模板9/69镜/19素材/84+207等恢复结果见E07报告及E07审计。
- 旧方法论未解释：参考E02抖音/XHS的具体“强剪辑+口播信息密度”和真实平台算法效应；本轮只有人工语义匹配，没建自动matching/评估。
- `fitTotal`不能照搬：真实TTS/ASR时长和镜头边界优先；本轮没有用fitTotal覆盖语音时长。
- 当前ingest的旧问题（尾截/句数=shots）E08未改main；应作为P0。视频cut指标新原型≠替代ingest的timeline construction。

## 6. 结论/优先级（回答最终问题）

1. 当前拆片助手距旧版：旧版有完整DNA字段与六函数，当前本地仍基本没有这些；新基线只恢复cut/keyframe/color/loudness局部客观指标，**差距仍大**。
2. 现在是否真理解视频：**仅局部客观测量**（cut/时长/色彩/响度/关键帧），无OCR/镜头/主体/语义/风格/hook inference−仍不是理解。
3. 历史爆款方法论是否提升质量：**未证明**。E07 Harness自评只说明B/C更有钩子/CTA结构；无盲评/受众。
4. VideoDNA是否有方法论外增益：**未证明**，只提出机制假设；C与B差异无因果检验。
5. 产品广告→雨林SUP：**概念上可迁移**，已有2个真实成片节选（公开示意素材，非真实现场）验证可剪辑产出；不能当商业效果。
6. →商业空间：**概念演示可**（E06 AI env）；缺真实商业空间素材；旧2.5D限制仍在。
7. 发现新规律：只能产生**假设池**，未验证；无PerformanceEvidence。
8. 自主闭环：**部分**：新本地检测+Critic修订执行；没有自动理解→新脚本→生产→盲评的全自动闭环。
9. 最大瓶颈：真实视觉语义/镜头语言/风格分析；缺乏独立评价、真实业务素材、真实表现数据和可信数据标注；当前ingest时间轴与shot命名问题仍待修。
10. 下一阶段最值得：先补**可验证多模态观察层**（shot cut、关键帧、OCR/ASR对齐、色彩、BPM/beats、镜头运动/景别/VLM描述+置信度）和**外部盲评/真实数据**；旧DNA只读typed适配；Director-Critic；不要先堆模板或买大模型。

## 7. 证据与限制

- `qa/E08_video_understanding.json`（cut命中/关键帧/色彩/响度）
- `qa/E08_critic_revision.json`（C→C2亮度客观值）
- `qa/qa_summary.json`
- 真实素材性质：E02=公开/示意；E05/E06=AI生成环境；故B1/B2不是真实客户/现场。
- 未验证：仅一个视频阈值调参→泛化；无盲评/专业/真实受众/业务数据；无外部模型；未测更大模型或新视频模型；旧analyze未重跑；E07 ABC是前轮。
- 本轮真实新文件：3个迁移再剪、1个C2修订；无新拍摄/无付费。
